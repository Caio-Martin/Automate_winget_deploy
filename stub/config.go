package main

// Leitura da configuracao embutida no fim do executavel. Codigo puro (sem
// dependencia de Windows) para os testes rodarem no Linux/CI.
//
// Formato, espelhado em montarExe() de src/js/app.js:
//
//	[stub.exe][JSON da config][uint32 LE tamanho do JSON]["WGTKCFG1"]

import (
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"regexp"
)

const (
	magic        = "WGTKCFG1"
	tamTrailer   = 12
	maxConfigLen = 1 << 20 // 1 MB: lista de apps nunca chega perto disso
)

type App struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Source string `json:"source"`
}

type Config struct {
	V      int   `json:"v"`
	Silent bool  `json:"silent"`
	Apps   []App `json:"apps"`
}

// Mesmo criterio do CI para Package Identifier. A config vem de um arquivo
// que o usuario baixou; um id com espaco ou aspas viraria argumento extra do
// winget. exec.Command nao passa por shell, mas validar aqui fecha a porta.
var idValido = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9.+_-]*$`)

func parseConfig(r io.ReaderAt, tamanho int64) (Config, error) {
	var cfg Config
	if tamanho < tamTrailer {
		return cfg, errors.New("arquivo truncado")
	}
	trailer := make([]byte, tamTrailer)
	if _, err := r.ReadAt(trailer, tamanho-tamTrailer); err != nil {
		return cfg, err
	}
	if string(trailer[4:]) != magic {
		return cfg, errors.New("este instalador não tem lista de apps (baixe de novo pelo site)")
	}
	n := int64(binary.LittleEndian.Uint32(trailer[:4]))
	if n <= 0 || n > maxConfigLen || n > tamanho-tamTrailer {
		return cfg, fmt.Errorf("tamanho de configuração inválido: %d", n)
	}
	buf := make([]byte, n)
	if _, err := r.ReadAt(buf, tamanho-tamTrailer-n); err != nil {
		return cfg, err
	}
	if err := json.Unmarshal(buf, &cfg); err != nil {
		return cfg, fmt.Errorf("configuração ilegível: %w", err)
	}
	if len(cfg.Apps) == 0 {
		return cfg, errors.New("a lista de apps está vazia")
	}
	for _, a := range cfg.Apps {
		if !idValido.MatchString(a.ID) {
			return cfg, fmt.Errorf("id de pacote inválido: %q", a.ID)
		}
		if a.Source != "" && a.Source != "winget" && a.Source != "msstore" {
			return cfg, fmt.Errorf("fonte inválida em %s: %q", a.ID, a.Source)
		}
	}
	return cfg, nil
}
