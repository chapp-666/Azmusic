# 从商标设计图生成 Android 各尺寸图标并替换 res 资源
# 用法: powershell -NoProfile -ExecutionPolicy Bypass -File android/build-icons.ps1
Add-Type -AssemblyName System.Drawing

$src = "C:\Users\阿泽Aza\Desktop\商标设计.png"
$resBase = "C:\Users\阿泽Aza\Documents\Kaifa_venue\Linux\Html\Azmusic\android\app\src\main\res"

if (-not (Test-Path $src)) { Write-Error "源图标不存在: $src"; exit 1 }

$img = [System.Drawing.Image]::FromFile($src)

$sizes = @{
  "mipmap-mdpi"    = 48
  "mipmap-hdpi"    = 72
  "mipmap-xhdpi"   = 96
  "mipmap-xxhdpi"  = 144
  "mipmap-xxxhdpi" = 192
}

foreach ($entry in $sizes.GetEnumerator()) {
  $dir = Join-Path $resBase $entry.Key
  $size = $entry.Value
  if (-not (Test-Path $dir)) { continue }

  # 主图标 + 圆形图标(直接缩放填满)
  foreach ($name in @("ic_launcher.png", "ic_launcher_round.png")) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.Clear([System.Drawing.Color]::White)
    $g.DrawImage($img, 0, 0, $size, $size)
    $bmp.Save((Join-Path $dir $name), [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $bmp.Dispose()
  }

  # 自适应图标前景(108dp 基准,内容缩放到 66% 居中,符合安全区)
  $fgSize = [int]($size * 2.25)
  $bmp = New-Object System.Drawing.Bitmap($fgSize, $fgSize)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)
  $pad = [int]($fgSize * 0.17)
  $draw = $fgSize - 2 * $pad
  $g.DrawImage($img, $pad, $pad, $draw, $draw)
  $bmp.Save((Join-Path $dir "ic_launcher_foreground.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

$img.Dispose()
Write-Output "图标生成完成"
