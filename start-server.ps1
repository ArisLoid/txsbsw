$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add('http://localhost:8080/')
$listener.Start()

Write-Host "Server started at http://localhost:8080/"
Write-Host "Press Ctrl+C to stop"

while ($listener.IsListening) {
    $context = $listener.GetContext()
    $request = $context.Request
    $response = $context.Response
    
    $filePath = $request.Url.LocalPath
    if ($filePath -eq '/') {
        $filePath = '/index.html'
    }
    
    $baseDir = $PSScriptRoot
    $fullPath = Join-Path $baseDir $filePath.TrimStart('/')
    
    $contentType = 'text/html'
    $extension = [System.IO.Path]::GetExtension($fullPath)
    
    switch ($extension) {
        '.css' { $contentType = 'text/css' }
        '.js' { $contentType = 'application/javascript' }
        '.json' { $contentType = 'application/json' }
        '.png' { $contentType = 'image/png' }
        '.jpg' { $contentType = 'image/jpeg' }
        '.jpeg' { $contentType = 'image/jpeg' }
        '.gif' { $contentType = 'image/gif' }
        '.ico' { $contentType = 'image/x-icon' }
    }
    
    $response.ContentType = $contentType
    $response.AddHeader('Access-Control-Allow-Origin', '*')
    
    if (Test-Path $fullPath -PathType Leaf) {
        $content = [System.IO.File]::ReadAllBytes($fullPath)
        $response.ContentLength64 = $content.Length
        $response.OutputStream.Write($content, 0, $content.Length)
        Write-Host "200 OK: $filePath"
    } else {
        $response.StatusCode = 404
        $notFound = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
        $response.OutputStream.Write($notFound, 0, $notFound.Length)
        Write-Host "404 Not Found: $filePath"
    }
    
    $response.Close()
}
