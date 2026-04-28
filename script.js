let originalImage = null;
let backgroundMaskData = null;
let canvasWidth = 0;
let canvasHeight = 0;
let useSimpleSegmentation = true;

const uploadArea = document.getElementById('uploadArea');
const fileInput = document.getElementById('fileInput');
const imageDisplay = document.getElementById('imageDisplay');
const controls = document.getElementById('controls');
const originalCanvas = document.getElementById('originalCanvas');
const segmentedCanvas = document.getElementById('segmentedCanvas');
const analyzeBtn = document.getElementById('analyzeBtn');
const resetBtn = document.getElementById('resetBtn');
const loadingOverlay = document.getElementById('loadingOverlay');
const loadingText = document.getElementById('loadingText');
const tempValue = document.getElementById('tempValue');
const tempIndicator = document.getElementById('tempIndicator');
const sampleBox = document.getElementById('sampleBox');
const rgbValue = document.getElementById('rgbValue');

const CTO_VALUES = {
    '1/8': 24,
    '1/4': 49,
    '1/2': 101,
    '3/4': 142,
    'Full': 159
};

const STANDARD_TEMPERATURES = {
    'TUNGSTEN_3200K': 3200,
    'TUNGSTEN_3400K': 3400,
    'DAYLIGHT_5500K': 5500,
    'DAYLIGHT_5600K': 5600,
    'FLASH_6000K': 6000,
    'OVERCAST_7000K': 7000,
    'SHADE_8000K': 8000
};

function init() {
    setupEventListeners();
    loadBackgroundRemoverModel();
}

function setupEventListeners() {
    uploadArea.addEventListener('click', () => fileInput.click());
    
    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('dragover');
    });
    
    uploadArea.addEventListener('dragleave', () => {
        uploadArea.classList.remove('dragover');
    });
    
    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleFileSelect(files[0]);
        }
    });
    
    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFileSelect(e.target.files[0]);
        }
    });
    
    analyzeBtn.addEventListener('click', analyzeColorTemperature);
    resetBtn.addEventListener('click', resetApp);
}

async function loadBackgroundRemoverModel() {
    showLoading('正在加载AI模型...');
    try {
        if (typeof self !== 'undefined' && self.tf && tf.loadLayersModel) {
            console.log('TensorFlow.js 已加载');
        }
        useSimpleSegmentation = true;
        hideLoading();
        console.log('使用智能背景检测模式');
    } catch (error) {
        console.error('模型加载状态:', error);
        useSimpleSegmentation = true;
        hideLoading();
    }
}

function handleFileSelect(file) {
    if (!file.type.startsWith('image/')) {
        alert('请选择图片文件');
        return;
    }
    
    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            originalImage = img;
            displayImage(img);
            performSmartSegmentation(img);
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function displayImage(img) {
    const maxWidth = 600;
    const maxHeight = 450;
    
    let width = img.width;
    let height = img.height;
    
    if (width > maxWidth) {
        height = (maxWidth / width) * height;
        width = maxWidth;
    }
    
    if (height > maxHeight) {
        width = (maxHeight / height) * width;
        height = maxHeight;
    }
    
    canvasWidth = Math.floor(width);
    canvasHeight = Math.floor(height);
    
    originalCanvas.width = canvasWidth;
    originalCanvas.height = canvasHeight;
    segmentedCanvas.width = canvasWidth;
    segmentedCanvas.height = canvasHeight;
    
    const ctx = originalCanvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvasWidth, canvasHeight);
    
    uploadArea.style.display = 'none';
    imageDisplay.style.display = 'flex';
    controls.style.display = 'flex';
}

function performSmartSegmentation(img) {
    showLoading('正在分析图片...');
    
    setTimeout(() => {
        try {
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = canvasWidth;
            tempCanvas.height = canvasHeight;
            const tempCtx = tempCanvas.getContext('2d');
            tempCtx.drawImage(img, 0, 0, canvasWidth, canvasHeight);
            
            const imageData = tempCtx.getImageData(0, 0, canvasWidth, canvasHeight);
            const mask = createAdaptiveBackgroundMask(imageData);
            
            drawSegmentedImageWithMask(mask, tempCtx);
            backgroundMaskData = mask;
            
            hideLoading();
        } catch (error) {
            console.error('分割失败:', error);
            hideLoading();
            alert('图片处理失败，请重试');
        }
    }, 100);
}

function createAdaptiveBackgroundMask(imageData) {
    const data = imageData.data;
    const width = imageData.width;
    const height = imageData.height;
    
    const mask = new Uint8Array(width * height);
    
    const edgeMargin = Math.max(1, Math.floor(Math.min(width, height) * 0.05));
    const centerRegion = {
        startX: Math.floor(width * 0.2),
        endX: Math.floor(width * 0.8),
        startY: Math.floor(height * 0.15),
        endY: Math.floor(height * 0.85)
    };
    
    let edgeR = 0, edgeG = 0, edgeB = 0;
    let edgeCount = 0;
    
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < edgeMargin; x++) {
            const idx = (y * width + x) * 4;
            edgeR += data[idx];
            edgeG += data[idx + 1];
            edgeB += data[idx + 2];
            edgeCount++;
        }
        for (let x = width - edgeMargin; x < width; x++) {
            const idx = (y * width + x) * 4;
            edgeR += data[idx];
            edgeG += data[idx + 1];
            edgeB += data[idx + 2];
            edgeCount++;
        }
    }
    
    for (let x = edgeMargin; x < width - edgeMargin; x++) {
        for (let y = 0; y < edgeMargin; y++) {
            const idx = (y * width + x) * 4;
            edgeR += data[idx];
            edgeG += data[idx + 1];
            edgeB += data[idx + 2];
            edgeCount++;
        }
        for (let y = height - edgeMargin; y < height; y++) {
            const idx = (y * width + x) * 4;
            edgeR += data[idx];
            edgeG += data[idx + 1];
            edgeB += data[idx + 2];
            edgeCount++;
        }
    }
    
    const avgEdgeR = edgeR / edgeCount;
    const avgEdgeG = edgeG / edgeCount;
    const avgEdgeB = edgeB / edgeCount;
    
    const edgeVariance = calculateColorVariance(data, width, height, 0, 0, width, edgeMargin);
    const edgeVariance2 = calculateColorVariance(data, width, height, 0, height - edgeMargin, width, height);
    
    const isBackgroundUniform = (edgeVariance + edgeVariance2) / 2 < 500;
    
    let cluster1 = { r: avgEdgeR, g: avgEdgeG, b: avgEdgeB, count: 0 };
    let cluster2 = { r: 128, g: 128, b: 128, count: 0 };
    
    for (let iteration = 0; iteration < 5; iteration++) {
        let newCluster1 = { r: 0, g: 0, b: 0, count: 0 };
        let newCluster2 = { r: 0, g: 0, b: 0, count: 0 };
        
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const idx = (y * width + x) * 4;
                const r = data[idx];
                const g = data[idx + 1];
                const b = data[idx + 2];
                
                const dist1 = colorDistance(r, g, b, cluster1.r, cluster1.g, cluster1.b);
                const dist2 = colorDistance(r, g, b, cluster2.r, cluster2.g, cluster2.b);
                
                if (dist1 < dist2) {
                    newCluster1.r += r;
                    newCluster1.g += g;
                    newCluster1.b += b;
                    newCluster1.count++;
                } else {
                    newCluster2.r += r;
                    newCluster2.g += g;
                    newCluster2.b += b;
                    newCluster2.count++;
                }
            }
        }
        
        if (newCluster1.count > 0) {
            cluster1.r = newCluster1.r / newCluster1.count;
            cluster1.g = newCluster1.g / newCluster1.count;
            cluster1.b = newCluster1.b / newCluster1.count;
        }
        if (newCluster2.count > 0) {
            cluster2.r = newCluster2.r / newCluster2.count;
            cluster2.g = newCluster2.g / newCluster2.count;
            cluster2.b = newCluster2.b / newCluster2.count;
        }
    }
    
    const distToEdge1 = colorDistance(cluster1.r, cluster1.g, cluster1.b, avgEdgeR, avgEdgeG, avgEdgeB);
    const distToEdge2 = colorDistance(cluster2.r, cluster2.g, cluster2.b, avgEdgeR, avgEdgeG, avgEdgeB);
    
    let backgroundCluster, foregroundCluster;
    if (distToEdge1 < distToEdge2) {
        backgroundCluster = cluster1;
        foregroundCluster = cluster2;
    } else {
        backgroundCluster = cluster2;
        foregroundCluster = cluster1;
    }
    
    const centerBrightness = calculateRegionBrightness(data, width, height, centerRegion);
    const edgeBrightness = (avgEdgeR + avgEdgeG + avgEdgeB) / 3;
    
    const subjectIsBrighter = centerBrightness > edgeBrightness + 10;
    
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const idx = (y * width + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            
            const isInCenterRegion = x >= centerRegion.startX && x <= centerRegion.endX &&
                                     y >= centerRegion.startY && y <= centerRegion.endY;
            
            const isNearEdge = x < edgeMargin || x >= width - edgeMargin ||
                              y < edgeMargin || y >= height - edgeMargin;
            
            const brightness = (r + g + b) / 3;
            
            const distToBackground = colorDistance(r, g, b, backgroundCluster.r, backgroundCluster.g, backgroundCluster.b);
            const distToForeground = colorDistance(r, g, b, foregroundCluster.r, foregroundCluster.g, foregroundCluster.b);
            
            let isBackground = false;
            
            const colorThreshold = isBackgroundUniform ? 35 : 50;
            
            if (isNearEdge) {
                if (distToBackground < colorThreshold + 10) {
                    isBackground = true;
                }
            }
            
            if (distToBackground < colorThreshold && distToBackground < distToForeground) {
                isBackground = true;
            }
            
            if (isInCenterRegion && !isBackground) {
                if (subjectIsBrighter && brightness > edgeBrightness + 20) {
                    isBackground = false;
                } else if (!subjectIsBrighter && brightness < edgeBrightness - 20) {
                    isBackground = false;
                }
            }
            
            const topRegion = y < height * 0.3;
            const bottomRegion = y > height * 0.7;
            
            if (topRegion || bottomRegion) {
                if (distToBackground < colorThreshold + 15) {
                    isBackground = true;
                }
            }
            
            if (isBackground) {
                mask[y * width + x] = 0;
            } else {
                mask[y * width + x] = 1;
            }
        }
    }
    
    const smoothedMask = smoothMask(mask, width, height);
    
    return smoothedMask;
}

function calculateColorVariance(data, width, height, startX, startY, endX, endY) {
    let sumR = 0, sumG = 0, sumB = 0;
    let sumR2 = 0, sumG2 = 0, sumB2 = 0;
    let count = 0;
    
    for (let y = startY; y < endY; y++) {
        for (let x = startX; x < endX; x++) {
            const idx = (y * width + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            
            sumR += r;
            sumG += g;
            sumB += b;
            sumR2 += r * r;
            sumG2 += g * g;
            sumB2 += b * b;
            count++;
        }
    }
    
    if (count === 0) return 0;
    
    const varR = (sumR2 / count) - Math.pow(sumR / count, 2);
    const varG = (sumG2 / count) - Math.pow(sumG / count, 2);
    const varB = (sumB2 / count) - Math.pow(sumB / count, 2);
    
    return (varR + varG + varB) / 3;
}

function calculateRegionBrightness(data, width, height, region) {
    let totalBrightness = 0;
    let count = 0;
    
    for (let y = region.startY; y <= region.endY; y++) {
        for (let x = region.startX; x <= region.endX; x++) {
            const idx = (y * width + x) * 4;
            totalBrightness += (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
            count++;
        }
    }
    
    return count > 0 ? totalBrightness / count : 0;
}

function colorDistance(r1, g1, b1, r2, g2, b2) {
    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    return Math.sqrt(dr * dr + dg * dg + db * db);
}

function smoothMask(mask, width, height) {
    const smoothed = new Uint8Array(mask.length);
    const kernelSize = 3;
    const halfKernel = Math.floor(kernelSize / 2);
    
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            let sum = 0;
            let count = 0;
            
            for (let ky = -halfKernel; ky <= halfKernel; ky++) {
                for (let kx = -halfKernel; kx <= halfKernel; kx++) {
                    const px = x + kx;
                    const py = y + ky;
                    
                    if (px >= 0 && px < width && py >= 0 && py < height) {
                        sum += mask[py * width + px];
                        count++;
                    }
                }
            }
            
            const ratio = sum / count;
            if (ratio > 0.5) {
                smoothed[y * width + x] = 1;
            } else if (ratio < 0.3) {
                smoothed[y * width + x] = 0;
            } else {
                smoothed[y * width + x] = mask[y * width + x];
            }
        }
    }
    
    return smoothed;
}

function drawSegmentedImageWithMask(mask, sourceCtx) {
    const width = canvasWidth;
    const height = canvasHeight;
    const ctx = segmentedCanvas.getContext('2d');
    
    const sourceImageData = sourceCtx.getImageData(0, 0, width, height);
    const sourceData = sourceImageData.data;
    
    const outputImageData = ctx.createImageData(width, height);
    const outputData = outputImageData.data;
    
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const idx = (y * width + x) * 4;
            const maskValue = mask[y * width + x];
            
            if (maskValue === 1) {
                outputData[idx] = sourceData[idx];
                outputData[idx + 1] = sourceData[idx + 1];
                outputData[idx + 2] = sourceData[idx + 2];
                outputData[idx + 3] = 255;
            } else {
                const factor = 0.6;
                outputData[idx] = Math.floor(sourceData[idx] * factor + 80);
                outputData[idx + 1] = Math.floor(sourceData[idx + 1] * factor + 80);
                outputData[idx + 2] = Math.floor(sourceData[idx + 2] * factor + 100);
                outputData[idx + 3] = 180;
            }
        }
    }
    
    ctx.putImageData(outputImageData, 0, 0);
    
    ctx.strokeStyle = 'rgba(100, 200, 255, 0.6)';
    ctx.lineWidth = 2;
    
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const current = mask[y * width + x];
            const left = mask[y * width + (x - 1)];
            const right = mask[y * width + (x + 1)];
            const up = mask[(y - 1) * width + x];
            const down = mask[(y + 1) * width + x];
            
            if (current === 1 && (left === 0 || right === 0 || up === 0 || down === 0)) {
                ctx.fillStyle = 'rgba(100, 200, 255, 0.8)';
                ctx.fillRect(x, y, 1, 1);
            }
        }
    }
}

function analyzeColorTemperature() {
    if (!backgroundMaskData || !originalImage) {
        alert('请先上传图片');
        return;
    }
    
    showLoading('正在分析背景色温...');
    
    setTimeout(() => {
        const width = canvasWidth;
        const height = canvasHeight;
        const ctx = originalCanvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;
        
        let totalR = 0;
        let totalG = 0;
        let totalB = 0;
        let pixelCount = 0;
        
        const edgeRegionSize = Math.max(1, Math.floor(Math.min(width, height) * 0.08));
        
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const isBackground = backgroundMaskData[y * width + x] === 0;
                const isNearEdge = x < edgeRegionSize || x >= width - edgeRegionSize ||
                                  y < edgeRegionSize || y >= height - edgeRegionSize;
                
                if (isBackground) {
                    const pixelIndex = (y * width + x) * 4;
                    
                    let weight = 1.0;
                    if (isNearEdge) {
                        weight = 1.5;
                    }
                    
                    totalR += data[pixelIndex] * weight;
                    totalG += data[pixelIndex + 1] * weight;
                    totalB += data[pixelIndex + 2] * weight;
                    pixelCount += weight;
                }
            }
        }
        
        if (pixelCount === 0) {
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                    const isNearEdge = x < edgeRegionSize || x >= width - edgeRegionSize ||
                                      y < edgeRegionSize || y >= height - edgeRegionSize;
                    
                    if (isNearEdge) {
                        const pixelIndex = (y * width + x) * 4;
                        totalR += data[pixelIndex];
                        totalG += data[pixelIndex + 1];
                        totalB += data[pixelIndex + 2];
                        pixelCount++;
                    }
                }
            }
        }
        
        if (pixelCount === 0) {
            hideLoading();
            alert('无法识别背景区域');
            return;
        }
        
        const avgR = totalR / pixelCount;
        const avgG = totalG / pixelCount;
        const avgB = totalB / pixelCount;
        
        const colorTemp = calculateColorTemperature(avgR, avgG, avgB);
        
        displayResults(colorTemp, avgR, avgG, avgB);
        updateCTOValues(colorTemp);
        
        hideLoading();
    }, 200);
}

function calculateColorTemperature(r, g, b) {
    const rNorm = r / 255;
    const gNorm = g / 255;
    const bNorm = b / 255;
    
    const rLinear = rNorm > 0.04045 ? Math.pow((rNorm + 0.055) / 1.055, 2.4) : rNorm / 12.92;
    const gLinear = gNorm > 0.04045 ? Math.pow((gNorm + 0.055) / 1.055, 2.4) : gNorm / 12.92;
    const bLinear = bNorm > 0.04045 ? Math.pow((bNorm + 0.055) / 1.055, 2.4) : bNorm / 12.92;
    
    const x = 0.4124 * rLinear + 0.3576 * gLinear + 0.1805 * bLinear;
    const y = 0.2126 * rLinear + 0.7152 * gLinear + 0.0722 * bLinear;
    const z = 0.0193 * rLinear + 0.1192 * gLinear + 0.9505 * bLinear;
    
    const total = x + y + z;
    
    if (total === 0 || y === 0) {
        return 6500;
    }
    
    const xChrom = x / total;
    const yChrom = y / total;
    
    const n = (xChrom - 0.3320) / (0.1858 - yChrom);
    let cct = 437 * Math.pow(n, 3) + 3601 * Math.pow(n, 2) + 6861 * n + 5517;
    
    const rRatio = r / (g + 0.001);
    const bRatio = b / (g + 0.001);
    
    if (rRatio > 1.1 && bRatio < 0.9) {
        cct = Math.max(2000, cct - 500);
    } else if (bRatio > 1.1 && rRatio < 0.9) {
        cct = Math.min(20000, cct + 500);
    }
    
    return Math.max(2000, Math.min(20000, cct));
}

function displayResults(temp, r, g, b) {
    const roundedTemp = Math.round(temp);
    tempValue.textContent = `${roundedTemp.toLocaleString()} K`;
    
    sampleBox.style.backgroundColor = `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
    rgbValue.textContent = `RGB: ${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}`;
    
    const minTemp = 2000;
    const maxTemp = 10000;
    let normalized = (temp - minTemp) / (maxTemp - minTemp);
    normalized = Math.max(0, Math.min(1, normalized));
    
    const position = normalized * 100;
    
    const existingStyle = document.getElementById('dynamic-indicator-style');
    if (existingStyle) {
        existingStyle.remove();
    }
    
    const style = document.createElement('style');
    style.id = 'dynamic-indicator-style';
    style.textContent = `
        .temp-indicator::after {
            display: block !important;
            left: ${position}% !important;
        }
    `;
    document.head.appendChild(style);
    
    updateTempColor(temp);
    
    showRecommendedFilter(temp);
}

function showRecommendedFilter(baseTemp) {
    const recommendationBox = document.getElementById('recommendationBox');
    const recommendedFilterEl = document.getElementById('recommendedFilter');
    
    const recommendedFilter = getRecommendedFilter(baseTemp, 5500);
    
    recommendationBox.style.display = 'block';
    recommendedFilterEl.textContent = recommendedFilter;
}

function updateTempColor(temp) {
    let color;
    if (temp < 4000) {
        color = '#ff9f43';
    } else if (temp < 6500) {
        color = '#ffd56b';
    } else if (temp < 8000) {
        color = '#64c8ff';
    } else {
        color = '#8b5cf6';
    }
    
    tempValue.style.color = color;
}

function updateCTOValues(baseTemp) {
    const ctoElements = {
        '1/8': document.getElementById('cto18'),
        '1/4': document.getElementById('cto14'),
        '1/2': document.getElementById('cto12'),
        '3/4': document.getElementById('cto34'),
        'Full': document.getElementById('ctoFull')
    };
    
    Object.entries(CTO_VALUES).forEach(([label, miredShift]) => {
        const adjustedTemp = calculateCTOAdjustment(baseTemp, miredShift);
        ctoElements[label].textContent = `${Math.round(adjustedTemp).toLocaleString()} K`;
    });
}

function calculateCTOAdjustment(baseTemp, miredShift) {
    const kelvinToMired = (k) => 1000000 / k;
    const miredToKelvin = (m) => 1000000 / m;
    
    const baseMired = kelvinToMired(baseTemp);
    const adjustedMired = baseMired + miredShift;
    
    return Math.max(2000, Math.min(20000, miredToKelvin(adjustedMired)));
}

function getRecommendedFilter(baseTemp, targetTemp = 5500) {
    const kelvinToMired = (k) => 1000000 / k;
    
    const baseMired = kelvinToMired(baseTemp);
    const targetMired = kelvinToMired(targetTemp);
    
    const requiredShift = targetMired - baseMired;
    
    let recommendedFilter = 'None';
    let closestDiff = Infinity;
    
    if (requiredShift > 0) {
        Object.entries(CTO_VALUES).forEach(([label, miredShift]) => {
            const diff = Math.abs(miredShift - requiredShift);
            if (diff < closestDiff) {
                closestDiff = diff;
                recommendedFilter = label + ' CTO';
            }
        });
    } else if (requiredShift < 0) {
        recommendedFilter = '需要 CTB 色片';
    }
    
    return recommendedFilter;
}

function resetApp() {
    originalImage = null;
    backgroundMaskData = null;
    
    uploadArea.style.display = 'block';
    imageDisplay.style.display = 'none';
    controls.style.display = 'none';
    
    if (canvasWidth > 0 && canvasHeight > 0) {
        originalCanvas.getContext('2d').clearRect(0, 0, canvasWidth, canvasHeight);
        segmentedCanvas.getContext('2d').clearRect(0, 0, canvasWidth, canvasHeight);
    }
    
    fileInput.value = '';
    
    tempValue.textContent = '-- K';
    tempValue.style.color = '#64c8ff';
    sampleBox.style.background = '#333';
    rgbValue.textContent = 'RGB: --';
    
    document.getElementById('cto18').textContent = '-- K';
    document.getElementById('cto14').textContent = '-- K';
    document.getElementById('cto12').textContent = '-- K';
    document.getElementById('cto34').textContent = '-- K';
    document.getElementById('ctoFull').textContent = '-- K';
    
    const existingStyle = document.getElementById('dynamic-indicator-style');
    if (existingStyle) {
        existingStyle.remove();
    }
}

function showLoading(text = '处理中...') {
    loadingText.textContent = text;
    loadingOverlay.style.display = 'flex';
}

function hideLoading() {
    loadingOverlay.style.display = 'none';
}

document.addEventListener('DOMContentLoaded', init);
