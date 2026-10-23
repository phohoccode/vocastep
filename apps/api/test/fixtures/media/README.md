# Self-generated audio fixtures (07P)

These files contain only a generated 440 Hz sine tone, or a generated black 16×16
video frame plus that tone. No speech, music, provider content, user recording or
PlayPhrase material is included. The fixture author dedicates these generated
signals/images to the public domain under **CC0-1.0**. FFmpeg is used only to
generate/independently inspect committed test assets; it is not a runtime dependency
and no upload is transcoded.

Generation on the task machine used the existing FFmpeg binary. Common input:

```
ffmpeg -f lavfi -i sine=frequency=440:sample_rate=44100:duration=0.12 -map_metadata -1 -c:a aac -profile:a aac_low -b:a 32k -fflags +bitexact -flags:a +bitexact -movflags +faststart tone-aac-lc.m4a
```

`tone-aac-stereo.m4a` uses sample_rate=48000, -ac 2, -b:a 64k and default moov-at-end.
`tone-alac.m4a` uses -c:a alac. `tone.mp3` uses -c:a libmp3lame -b:a 32k;
`tone.wav` uses -c:a pcm_s16le; `tone.ogg` uses -c:a libvorbis. Each uses the same
generated 0.12-second input, stripped metadata and bitexact options.
`video-and-audio.mp4` combines `color=c=black:s=16x16:r=10:d=0.12` with the valid
AAC-LC fixture, -c:v mpeg4 -c:a copy -shortest. It is a genuinely muxed negative
fixture, never accepted merely by renaming it `.m4a`.

Verify with `ffprobe -v error -show_entries stream=codec_name,codec_type,profile,sample_rate,channels -show_entries format=duration,size -of json <fixture>`.
Positive M4A fixtures contain one AAC LC audio track (44100 Hz mono and 48000 Hz
stereo respectively). Their bytes are decoded independently during task verification;
unit/HTTP/DB tests read the actual files without requiring FFmpeg to be installed.
