# escreve os quadros 1168–1367 (parte i de k) sem perda; do 1168 ao 1187 o quadro é o do filme
import sys,subprocess,cv2,numpy as np
import nova as N
i,k=int(sys.argv[1]),int(sys.argv[2]);A,B=1168,1368;E=np.linspace(A,B,k+1).astype(int);j=int(sys.argv[3]) if len(sys.argv)>3 else 0
p=subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","bgr24","-s","1920x1080","-r","24","-i","-","-c:v","libx264","-preset","veryfast","-crf","6","-pix_fmt","yuv420p","-vf","scale=out_color_matrix=bt709:out_range=tv","-colorspace","bt709","-color_range","tv","-threads","1",N.W+f"p{i:02d}.mp4"],stdin=subprocess.PIPE)
for n in range(E[i],E[i+1]):
    y=N.quadro(n) if n>=1188 else cv2.imread(N.W+f"q/{n-1147:04d}.png");p.stdin.write(y.tobytes())
p.stdin.close();p.wait();print("parte",i,"ok")
