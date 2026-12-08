//go:build windows

package main

// Tamanho do download. Sem console o winget nao imprime a barra dele, so
// "Downloading <url>". Um HEAD nessa URL da o tamanho do instalador, que vai
// para a janela ("Baixando 57,3 MB..."). O quanto ja chegou nao da para medir
// de fora: o winget baixa pelo Delivery Optimization, que so grava o arquivo
// no fim (testado na VM: o .tmp fica com 0 bytes ate terminar).

import (
	"net/http"
	"time"
)

func tamanhoRemoto(url string) int64 {
	cli := &http.Client{Timeout: 8 * time.Second}
	resp, err := cli.Head(url)
	if err != nil {
		return 0
	}
	resp.Body.Close()
	if resp.StatusCode >= 300 || resp.ContentLength < 0 {
		return 0
	}
	return resp.ContentLength
}

// mostrarTamanho consulta o tamanho em segundo plano e atualiza a janela, a
// menos que o winget ja tenha passado para a fase seguinte (parar()).
func mostrarTamanho(url string, fase func(Fase)) (parar func()) {
	fim := make(chan struct{})
	go func() {
		total := tamanhoRemoto(url)
		select {
		case <-fim:
		default:
			if total > 0 {
				fase(FaseDownload(total))
			}
		}
	}()
	fechado := false
	return func() {
		if !fechado {
			fechado = true
			close(fim)
		}
	}
}
