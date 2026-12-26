package main

import (
	"os"
	"time"
)

// criarLog cria o log da instalacao em dir (vazio = %TEMP%). O nome continua
// legivel (winget-toolkit-AAAAMMDD-HHMMSS-<aleatorio>.log), mas o arquivo sai de
// os.CreateTemp: sufixo aleatorio e O_EXCL, entao nunca reaproveita, trunca nem
// segue um arquivo ou link que outro processo deixou no caminho. O .exe roda
// elevado e o %TEMP% e gravavel pelo usuario comum.
func criarLog(dir string) (*os.File, error) {
	return os.CreateTemp(dir, "winget-toolkit-"+time.Now().Format("20060102-150405")+"-*.log")
}
