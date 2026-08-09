# 从商标设计图生成 Windows 应用图标(256px PNG + ICO)
# 用法: powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand <UTF-16LE base64>
Add-Type -AssemblyName System.Drawing

$src = "C:\Users\阿泽Aza\Desktop\商标设计.png"
$buildDir = "C:\Users\阿泽Aza\Documents\Kaifa_venue\Linux\Html\Azmusic\build"

if (-not (Test-Path $buildDir)) { New-Item -ItemType Directory -Path $buildDir | Out-Null }
if (-not (Test-Path $src)) { Write-Error "源图标不存在: $src"; exit 1 }

$img = [System.Drawing.Image]::FromFile($src)

# 256x256 PNG(electron-builder 会自动据此生成多尺寸 ico)
$bmp = New-Object System.Drawing.Bitmap(256, 256)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.Clear([System.Drawing.Color]::White)
$g.DrawImage($img, 0, 0, 256, 256)
$bmp.Save((Join-Path $buildDir "icon.png"), [System.Drawing.Imaging.ImageFormat]::Png)

# 256x256 ICO(窗口/任务栏图标)
$hicon = $bmp.GetHicon()
$icon = [System.Drawing.Icon]::FromHandle($hicon)
$fs = [System.IO.File]::Create((Join-Path $buildDir "icon.ico"))
$icon.Save($fs)
$fs.Close()

$g.Dispose(); $bmp.Dispose(); $icon.Dispose(); $img.Dispose()
Write-Output "Windows 图标生成完成"
