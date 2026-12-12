[CmdletBinding()]
param(
    [string]$Captions = (Join-Path $PSScriptRoot 'voiceover.vtt'),
    [string]$Output = (Join-Path $PSScriptRoot 'narration.wav'),
    [string]$Encoder = 'ffmpeg',
    [string]$Voice = 'Microsoft Hazel Desktop'
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$culture = [Globalization.CultureInfo]::InvariantCulture
$clipDuration = 22.0
$temporary = Join-Path ([IO.Path]::GetTempPath()) ('barter-narration-' + [guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($temporary) | Out-Null

function Encode([string[]]$Arguments) {
    & $Encoder -hide_banner -loglevel error -y @Arguments
    if ($LASTEXITCODE -ne 0) { throw "FFmpeg could not prepare the voice track." }
}
function Number([double]$value) { $value.ToString('0.######', $culture) }

try {
    $cues = [regex]::Matches([IO.File]::ReadAllText($Captions),
        '(?m)^(\d\d:\d\d:\d\d\.\d{3}) --> (\d\d:\d\d:\d\d\.\d{3})\r?\n([^\r\n]+)')
    if ($cues.Count -eq 0) { throw 'No timed voice cues were found.' }
    $inputs = @()
    $graph = @()
    $sources = ''
    for ($i = 0; $i -lt $cues.Count; $i++) {
        $cue = $cues[$i]
        $start = [TimeSpan]::Parse($cue.Groups[1].Value, $culture).TotalSeconds
        $end = [TimeSpan]::Parse($cue.Groups[2].Value, $culture).TotalSeconds
        if ($end -gt $clipDuration) { throw 'A cue exceeds the film duration.' }
        $sentence = $cue.Groups[3].Value -creplace '\bIF\b','if'
        $wave = Join-Path $temporary "take-$i.wav"
        $trimmed = Join-Path $temporary "trimmed-$i.pcm"
        $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
        try {
            $synth.SelectVoice($Voice)
            $synth.Rate = 0
            $synth.SetOutputToWaveFile($wave)
            $synth.Speak($sentence)
        } finally {
            $synth.Dispose()
        }
        $trim = 'silenceremove=start_periods=1:start_duration=0.025:start_threshold=-49dB:start_silence=0.020,areverse'
        Encode @('-i',$wave,'-af',"$trim,$trim",'-ac','1','-ar','48000','-f','s16le',$trimmed)
        $duration = (Get-Item -LiteralPath $trimmed).Length / 96000.0
        if ($duration -lt 0.2) { throw "Empty voice take $i." }
        # Respect the cue boundaries while keeping the original phrasing and pitch.
        $tempo = [Math]::Max(0.91, $duration / ($end - $start - 0.04))
        $delay = [int][Math]::Round($start * 1000)
        $inputs += @('-f','s16le','-ar','48000','-ac','1','-i',$trimmed)
        $graph += "[$($i):a]atempo=$(Number $tempo),adelay=$delay[v$i]"
        $sources += "[v$i]"
        Write-Output ("Cue {0} at {1} s, speech {2} s, tempo {3}" -f ($i+1),(Number $start),(Number $duration),(Number $tempo))
    }
    $graph += "${sources}amix=inputs=$($cues.Count):normalize=0,apad,atrim=duration=$(Number $clipDuration),loudnorm=I=-16.5:TP=-2:LRA=7,aresample=48000[a]"
    Encode ($inputs + @('-filter_complex',($graph -join ';'),'-map','[a]','-ac','1','-ar','48000','-c:a','pcm_s16le',$Output))
} finally {
    # Remove only the individual temporary files created by this process.
    [IO.Directory]::EnumerateFiles($temporary) | ForEach-Object { [IO.File]::Delete($_) }
    [IO.Directory]::Delete($temporary)
}
