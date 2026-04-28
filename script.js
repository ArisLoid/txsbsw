let originalImage = null;
let segmentedImageData = null;
let segmenter = null;
let isModelLoaded = false;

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
    '1/8': 0.125,
    '1/4': 0.25,
    '1/2': 0.5,
    '3/4': 0.75,
    'Full': 1.0
};

function init() {
    setupEventListeners();
    loadModel();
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

async function loadModel() {
    showLoading('正在加载AI模型...');
    try {
        const model = bodySegmentation.SupportedModels.MediaPipeSelfieSegmentation;
        const segmenterConfig = {
            runtime: 'tfjs',
            modelType: 'general'
        };
        
        segmenter = await bodySegmentation.createSegmenter(model, segmenterConfig);
        isModelLoaded = true;
        hideLoading();
        console.log('模型加载完成');
    } catch (error) {
        console.error('模型加载失败:', error);
        hideLoading();
        alert('AI模型加载失败，请刷新页面重试');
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
        img.onload = () => {
            originalImage = img;
            displayImage(img);
            performSegmentation(img);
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
    
    originalCanvas.width = width;
    originalCanvas.height = height;
    segmentedCanvas.width = width;
    segmentedCanvas.height = height;
    
    const ctx = originalCanvas.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);
    
    uploadArea.style.display = 'none';
    imageDisplay.style.display = 'flex';
    controls.style.display = 'flex';
}

async function performSegmentation(img) {
    if (!isModelLoaded || !segmenter) {
        alert('模型尚未加载完成，请稍候');
        return;
    }
    
    showLoading('正在进行人物分割...');
    
    try {
        const segmentation = await segmenter.segmentPeople(img);
        
        if (segmentation.length > 0) {
            const mask = segmentation[0].mask;
            drawSegmentedImage(mask, img);
            segmentedImageData = mask;
        }
        
        hideLoading();
    } catch (error) {
        console.error('分割失败:', error);
        hideLoading();
        alert('人物分割失败，请重试');
    }
}

function drawSegmentedImage(mask, img) {
    const width = segmentedCanvas.width;
    const height = segmentedCanvas.height;
    const ctx = segmentedCanvas.getContext('2d');
    
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = height;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.drawImage(img, 0, 0, width, height);
    
    const imageData = tempCtx.getImageData(0, 0, width, height);
    const data = imageData.data;
    
    const maskWidth = mask.width;
    const maskHeight = mask.height;
    const maskData = mask.data;
    
    const scaleX = maskWidth / width;
    const scaleY = maskHeight / height;
    
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const maskX = Math.floor(x * scaleX);
            const maskY = Math.floor(y * scaleY);
            const maskIndex = maskY * maskWidth + maskX;
            const pixelIndex = (y * width + x) * 4;
            
            const maskValue = maskData[maskIndex];
            
            if (maskValue < 0.5) {
                const factor = 0.7;
                data[pixelIndex] = Math.floor(data[pixelIndex] * factor + 100);
                data[pixelIndex + 1] = Math.floor(data[pixelIndex + 1] * factor + 100);
                data[pixelIndex + 2] = Math.floor(data[pixelIndex + 2] * factor + 100);
            }
        }
    }
    
    tempCtx.putImageData(imageData, 0, 0);
    
    ctx.clearRect(0, 0, width, height);
    
    ctx.fillStyle = 'rgba(200, 200, 255, 0.3)';
    ctx.fillRect(0, 0, width, height);
    
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const maskX = Math.floor(x * scaleX);
            const maskY = Math.floor(y * scaleY);
            const maskIndex = maskY * maskWidth + maskX;
            
            if (maskData[maskIndex] >= 0.5) {
                const srcData = tempCtx.getImageData(x, y, 1, 1).data;
                ctx.fillStyle = `rgba(${srcData[0]}, ${srcData[1]}, ${srcData[2]}, ${srcData[3] / 255})`;
                ctx.fillRect(x, y, 1, 1);
            }
        }
    }
    
    ctx.strokeStyle = 'rgba(100, 200, 255, 0.5)';
    ctx.lineWidth = 2;
    
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const maskX = Math.floor(x * scaleX);
            const maskY = Math.floor(y * scaleY);
            const maskIndex = maskY * maskWidth + maskX;
            
            if (maskData[maskIndex] >= 0.5) {
                const neighbors = [
                    [x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]
                ];
                
                let isEdge = false;
                for (const [nx, ny] of neighbors) {
                    if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                        const nmx = Math.floor(nx * scaleX);
                        const nmy = Math.floor(ny * scaleY);
                        const nmi = nmy * maskWidth + nmx;
                        
                        if (maskData[nmi] < 0.5) {
                            isEdge = true;
                            break;
                        }
                    }
                }
                
                if (isEdge) {
                    ctx.fillStyle = 'rgba(100, 200, 255, 0.8)';
                    ctx.fillRect(x, y, 1, 1);
                }
            }
        }
    }
}

function analyzeColorTemperature() {
    if (!segmentedImageData || !originalImage) {
        alert('请先上传并处理图片');
        return;
    }
    
    showLoading('正在分析背景色温...');
    
    setTimeout(() => {
        const width = originalCanvas.width;
        const height = originalCanvas.height;
        const ctx = originalCanvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;
        
        const mask = segmentedImageData;
        const maskWidth = mask.width;
        const maskHeight = mask.height;
        const maskData = mask.data;
        
        const scaleX = maskWidth / width;
        const scaleY = maskHeight / height;
        
        let totalR = 0;
        let totalG = 0;
        let totalB = 0;
        let pixelCount = 0;
        
        const step = 4;
        
        for (let y = 0; y < height; y += step) {
            for (let x = 0; x < width; x += step) {
                const maskX = Math.floor(x * scaleX);
                const maskY = Math.floor(y * scaleY);
                const maskIndex = maskY * maskWidth + maskX;
                
                if (maskData[maskIndex] < 0.5) {
                    const pixelIndex = (y * width + x) * 4;
                    totalR += data[pixelIndex];
                    totalG += data[pixelIndex + 1];
                    totalB += data[pixelIndex + 2];
                    pixelCount++;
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
    }, 500);
}

function calculateColorTemperature(r, g, b) {
    let x = 0.412453 * r + 0.357580 * g + 0.180423 * b;
    let y = 0.212671 * r + 0.715160 * g + 0.072169 * b;
    let z = 0.019334 * r + 0.119193 * g + 0.950227 * b;
    
    const total = x + y + z;
    
    if (total === 0) {
        return 6500;
    }
    
    x = x / total;
    y = y / total;
    
    const n = (x - 0.3320) / (0.1858 - y);
    const cct = 437 * n * n * n + 3601 * n * n + 6861 * n + 5517;
    
    return Math.max(2000, Math.min(20000, cct));
}

function displayResults(temp, r, g, b) {
    const roundedTemp = Math.round(temp);
    tempValue.textContent = `${roundedTemp.toLocaleString()} K`;
    
    sampleBox.style.backgroundColor = `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
    rgbValue.textContent = `RGB: ${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}`;
    
    const indicator = tempIndicator;
    indicator.style.display = 'block';
    
    const minTemp = 2000;
    const maxTemp = 10000;
    let normalized = (temp - minTemp) / (maxTemp - minTemp);
    normalized = Math.max(0, Math.min(1, normalized));
    
    const position = normalized * 100;
    
    const style = document.createElement('style');
    style.textContent = `
        .temp-indicator::after {
            display: block !important;
            left: ${position}% !important;
        }
    `;
    document.head.appendChild(style);
    
    updateTempColor(temp);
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
    
    Object.entries(CTO_VALUES).forEach(([label, factor]) => {
        const adjustedTemp = calculateCTOAdjustment(baseTemp, factor);
        ctoElements[label].textContent = `${Math.round(adjustedTemp).toLocaleString()} K`;
    });
}

function calculateCTOAdjustment(baseTemp, ctoFactor) {
    const tempReduction = 500 * ctoFactor;
    
    const kelvinToMired = (k) => 1000000 / k;
    const miredToKelvin = (m) => 1000000 / m;
    
    const baseMired = kelvinToMired(baseTemp);
    const ctoMiredShift = 150 * ctoFactor;
    const adjustedMired = baseMired + ctoMiredShift;
    
    return miredToKelvin(adjustedMired);
}

function resetApp() {
    originalImage = null;
    segmentedImageData = null;
    
    uploadArea.style.display = 'block';
    imageDisplay.style.display = 'none';
    controls.style.display = 'none';
    
    originalCanvas.getContext('2d').clearRect(0, 0, originalCanvas.width, originalCanvas.height);
    segmentedCanvas.getContext('2d').clearRect(0, 0, segmentedCanvas.width, segmentedCanvas.height);
    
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
    
    const existingStyle = document.querySelector('style[data-dynamic]');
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
