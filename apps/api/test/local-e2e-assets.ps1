param([Parameter(Mandatory=$true)][string]$Directory)
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName System.Speech
  Add-Type -AssemblyName System.Drawing
  $speech = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $voice = $speech.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'en-*' } | Select-Object -First 1
  if (-not $voice) { throw 'English voice unavailable' }
  $speech.SelectVoice($voice.VoiceInfo.Name)
  $speech.Rate = -2
  $words = @('apple','book','cat','dog','milk')
  for ($i=0; $i -lt $words.Count; $i++) {
    $word = $words[$i]
    $bitmap = New-Object System.Drawing.Bitmap(480,320)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.Clear([System.Drawing.Color]::White)
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::Navy,5)
    $brush = [System.Drawing.Brushes]::CornflowerBlue
    switch ($word) {
      apple {
        $graphics.FillEllipse([System.Drawing.Brushes]::Red,155,80,170,150)
        $graphics.DrawLine($pen,240,85,250,40)
        $graphics.FillEllipse([System.Drawing.Brushes]::Green,245,43,45,20)
      }
      book {
        $graphics.FillRectangle($brush,130,60,220,170)
        $graphics.DrawRectangle($pen,130,60,220,170)
        $graphics.DrawLine($pen,155,60,155,230)
        $graphics.DrawLine($pen,185,100,315,100)
      }
      cat {
        $graphics.FillEllipse($brush,150,65,180,155)
        $graphics.DrawLine($pen,155,100,165,40); $graphics.DrawLine($pen,165,40,200,72)
        $graphics.DrawLine($pen,280,72,315,40); $graphics.DrawLine($pen,315,40,325,100)
        $graphics.FillEllipse([System.Drawing.Brushes]::Black,195,115,12,15)
        $graphics.FillEllipse([System.Drawing.Brushes]::Black,273,115,12,15)
        $graphics.DrawLine($pen,232,155,248,155)
      }
      dog {
        $graphics.FillEllipse([System.Drawing.Brushes]::Tan,150,65,180,155)
        $graphics.FillEllipse([System.Drawing.Brushes]::Brown,118,70,60,140)
        $graphics.FillEllipse([System.Drawing.Brushes]::Brown,302,70,60,140)
        $graphics.FillEllipse([System.Drawing.Brushes]::Black,195,115,12,15)
        $graphics.FillEllipse([System.Drawing.Brushes]::Black,273,115,12,15)
        $graphics.FillEllipse([System.Drawing.Brushes]::Black,223,155,34,25)
      }
      milk {
        $graphics.FillRectangle($brush,165,85,150,150)
        $graphics.DrawRectangle($pen,165,85,150,150)
        $graphics.DrawLine($pen,165,85,195,45);$graphics.DrawLine($pen,195,45,285,45)
        $graphics.DrawLine($pen,285,45,315,85)
      }
    }
    $font = New-Object System.Drawing.Font('Arial',15)
    $graphics.DrawString('LOCAL E2E TEST ONLY', $font, [System.Drawing.Brushes]::Black, 100, 265)
    $bitmap.Save((Join-Path $Directory ($word+'.png')), [System.Drawing.Imaging.ImageFormat]::Png)
    $font.Dispose();$pen.Dispose();$graphics.Dispose();$bitmap.Dispose()
    $speech.SetOutputToWaveFile((Join-Path $Directory ($word+'.wav')))
    $speech.Speak($word)
    $speech.SetOutputToNull()
  }
  $speech.Dispose()
  Write-Output 'PASS: five original PNG fixtures and five English spoken-word WAV fixtures.'
} catch {
  Write-Output 'BLOCKED: local drawing or English speech synthesis failed; details suppressed.'
  exit 1
}
