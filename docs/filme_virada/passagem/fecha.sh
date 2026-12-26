#!/bin/bash
# troca os quadros 1168–1367 nos dois filmes; o que vem antes é copiado, sem recodificar
set -e
W=/tmp/claude-0/s/018594160219/scratchpad/b17; F=/home/user/Nation-Commander/public/epoca/filme; cd $W
for i in 00 01 02 03; do echo "file 'p$i.mp4'"; done > partes.txt
C="cabac=1:ref=5:me=hex:subme=8:trellis=2:bframes=3:b_adapt=1:direct=auto:weightp=2:keyint=48:min-keyint=4:rc-lookahead=48:threads=6"
troca() { # altura crf maxrate bufsize perfil nivel
  git -C $F show 653e26f:./1914-1939-$1.mp4 > velho-$1.mp4
  ffmpeg -v error -y -f concat -i partes.txt -vf "scale=-2:$1:flags=lanczos,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709" -an -c:v libx264 -preset slow -profile:v $5 -level $6 -crf $2 -maxrate $3 -bufsize $4 -x264-params "$C" -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv novo-$1.mp4
  # emenda sem recodificar: os 1168 primeiros quadros do filme velho (grupo fechado) mais os 200 novos
  ffmpeg -v error -y -i velho-$1.mp4 -an -c copy -frames:v 1168 -video_track_timescale 12288 a-$1.mp4
  printf "file 'a-$1.mp4'\nfile 'novo-$1.mp4'\n" > l-$1.txt
  ffmpeg -v error -y -f concat -i l-$1.txt -c copy -video_track_timescale 12288 -movflags +faststart final-$1.mp4
  ffprobe -v error -count_frames -select_streams v -show_entries stream=nb_read_frames,duration,level,profile,bit_rate -of default=nw=1 final-$1.mp4
}
troca 1080 23.5 4200k 8000k high 5.0 & troca 720 24 1900k 3800k main 3.1 & wait
