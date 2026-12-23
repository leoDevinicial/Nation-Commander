// Nations Commander, versão de teste para Windows: um .exe único com o jogo dentro.
//
// O programa serve os arquivos do build em 127.0.0.1 (nada fica aberto para a rede) e abre o jogo numa janela própria do
// Edge ou do Chrome, com perfil separado (as partidas salvas ficam nele). Fechar a janela encerra tudo. Ver docs/VERSAO_EXE.md.
package main

import (
	"embed"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"strings"
	"time"
)

//go:embed all:site
var site embed.FS

// Porta fixa: o navegador guarda as partidas salvas por endereço, e o endereço precisa ser o mesmo a cada abertura.
const addr = "127.0.0.1:47914"

// Tipos fixos: no Windows a tabela vem do registro, e um registro alterado entrega .js como texto (tela em branco).
var types = map[string]string{
	".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
	".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png",
	".webp": "image/webp", ".jpg": "image/jpeg", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav",
	".woff2": "font/woff2", ".woff": "font/woff", ".wasm": "application/wasm", ".pdf": "application/pdf",
}

func handler(root fs.FS) http.Handler {
	files := http.FileServerFS(root)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != addr { // só a própria janela do jogo
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		name := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
		has := func(n string) bool { st, err := fs.Stat(root, n); return err == nil && !st.IsDir() }
		if strings.HasSuffix(name, ".wav") && !has(name) {
			// a trilha em WAV vai comprimida no .exe
			name = strings.TrimSuffix(name, ".wav") + ".ogg"
			r.URL.Path = "/" + name
		}
		if !has(name) {
			if path.Ext(name) != "" {
				http.NotFound(w, r)
				return
			}
			name, r.URL.Path = "index.html", "/"
		}
		if t := types[path.Ext(name)]; t != "" {
			w.Header().Set("Content-Type", t)
		}
		w.Header().Set("Cache-Control", "no-cache")
		files.ServeHTTP(w, r)
	})
}

func browser() string {
	for _, rel := range []string{`Microsoft\Edge\Application\msedge.exe`, `Google\Chrome\Application\chrome.exe`} {
		for _, base := range []string{"ProgramFiles(x86)", "ProgramFiles", "LocalAppData"} {
			if dir := os.Getenv(base); dir != "" {
				if p := filepath.Join(dir, rel); exists(p) {
					return p
				}
			}
		}
	}
	return ""
}

func exists(p string) bool { _, err := os.Stat(p); return err == nil }

func main() {
	root, err := fs.Sub(site, "site")
	if err != nil {
		panic(err)
	}
	ln, err := net.Listen("tcp", addr)
	if err == nil {
		go func() { _ = http.Serve(ln, handler(root)) }()
	} // porta ocupada: o jogo já está aberto, e a janela nova usa o mesmo servidor
	if os.Getenv("NC_SERVE_ONLY") == "1" { // conferência sem janela
		time.Sleep(time.Hour)
		return
	}
	url := "http://" + addr + "/"
	if exe := browser(); exe != "" {
		cache, err := os.UserCacheDir()
		if err != nil {
			cache = os.TempDir()
		}
		cmd := exec.Command(exe, "--app="+url, "--user-data-dir="+filepath.Join(cache, "NationsCommanderTeste"),
			"--no-first-run", "--no-default-browser-check", "--start-maximized", "--force_high_performance_gpu", "--disable-background-mode")
		start := time.Now()
		if cmd.Run() == nil && time.Since(start) > 10*time.Second {
			return // a janela fechou
		}
	} else {
		_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	}
	// navegador que devolve o controle na hora: não dá para saber quando a janela fecha
	if ln != nil {
		time.Sleep(6 * time.Hour)
	}
}
