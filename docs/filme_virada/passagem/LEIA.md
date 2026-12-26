# Passagem do B-17: da filmagem ao low poly (26/12)

Refaz só os quadros 1168–1367 do filme pronto (o 1168 é um quadro-chave; antes dele o vídeo é copiado sem recodificar). Não precisa da filmagem de origem.
Os caminhos são os da máquina em que foi feito: trocar `W` nos programas.

1. Extrair os quadros do filme de 1080 a partir do 1148: `q/0001.png` é o 1148 (`q/k` = filme `k + 1147`).
2. Copiar `cena-b17.ts.txt` para `src/__gal.ts` (temporário, nunca no commit), `../cam.json` para junto do `pal.cjs` e abrir `npx vite --port 5193`.
3. `linha2.py` gera `lp2.json` (instante, luz `k`, giro das hélices); `node pal.cjs lp2.json lp2 I 4`, com I de 0 a 3, desenha os quadros, o mapa das
   facetas (`NNNN-id.png`, um número por plano do modelo) e a posição dos 15 pontos (`marksI.json`).
Os pontos do modelo estão em `pontos.json`, e os do filme no quadro 1209, em `lm.json`.
4. `lk.py` dá, por quadro, a diferença entre os pontos filmados (marcados à mão em 5 quadros e seguidos entre eles) e os do modelo: `lk.npz` (já pronto aqui; o `lk.py` precisa das posições do modelo por quadro, em `t3/marks0.json`).
5. `nova.py` monta cada quadro (`python3 nova.py prova.png 1190 1200 …` para conferir); `junta.py` grava as partes e `fecha.sh` troca o trecho nos dois filmes,
   com os mesmos ajustes do codificador, para a parte antiga e a nova emendarem sem recodificar.
