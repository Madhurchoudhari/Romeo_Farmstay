# Run from E:\Romeofarmstay once ffmpeg is installed and available on PATH
$Source = "E:\Romeofarmstay\gallery\hero_video.mp4"
$OutDir = "E:\Romeofarmstay\apps\web\public\assets\video"

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

ffmpeg -y -i $Source -vcodec libx264 -crf 26 -preset slow -vf "scale=1920:-2" -an -movflags +faststart "$OutDir\hero_1080.mp4"
ffmpeg -y -i $Source -vcodec libx264 -crf 28 -preset slow -vf "scale=1280:-2" -an -movflags +faststart "$OutDir\hero_720.mp4"
ffmpeg -y -i $Source -c:v libvpx-vp9 -crf 34 -b:v 0 -an "$OutDir\hero.webm"
ffmpeg -y -i $Source -vframes 1 -q:v 2 "$OutDir\hero_poster.jpg"
ffmpeg -y -sseof -0.1 -i $Source -vframes 1 -q:v 2 "$OutDir\hero_last_frame.jpg"

Write-Host "Optimized hero video assets written to $OutDir"
