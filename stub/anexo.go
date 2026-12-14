package main

// Anexo com os programas do catalogo completo que nao couberam no nome do
// arquivo (o Windows limita o caminho a 260 caracteres). Codigo puro, testavel no
// Linux. Formato, espelhado em montarAnexo() de src/js/app.js:
//
//	<.exe original><ids separados por \n, em UTF-8><tamanho do texto: uint32 little-endian>WGTKEXT1
//
// So existe quando a lista nao cabe no nome: o caso comum continua sendo o mesmo
// binario para todo mundo. Um anexo invalida assinatura digital, entao o site so
// o usa quando nao ha outro jeito.

import (
	"encoding/binary"
	"errors"
	"io"
	"strings"
)

const (
	magicoAnexo   = "WGTKEXT1"
	maxAnexoBytes = 1 << 20 // 1 MiB de ids: muito alem de qualquer uso real
	maxAnexoIDs   = 2000
)

// lerAnexo devolve os ids anexados ao fim do arquivo, ou nil se nao ha anexo.
func lerAnexo(r io.ReaderAt, tamanho int64) ([]string, error) {
	rodape := int64(len(magicoAnexo) + 4)
	if tamanho < rodape {
		return nil, nil
	}
	fim := make([]byte, rodape)
	if _, err := r.ReadAt(fim, tamanho-rodape); err != nil {
		return nil, nil
	}
	if string(fim[4:]) != magicoAnexo {
		return nil, nil // sem anexo
	}
	n := int64(binary.LittleEndian.Uint32(fim[:4]))
	if n > maxAnexoBytes || n > tamanho-rodape {
		return nil, errors.New("a lista de programas anexada ao arquivo está corrompida. Baixe de novo pelo site")
	}
	corpo := make([]byte, n)
	if _, err := r.ReadAt(corpo, tamanho-rodape-n); err != nil {
		return nil, errors.New("não consegui ler a lista de programas anexada ao arquivo. Baixe de novo pelo site")
	}
	var ids []string
	for _, id := range strings.Split(string(corpo), "\n") {
		if id = strings.TrimSpace(id); id != "" {
			ids = append(ids, id)
		}
	}
	if len(ids) > maxAnexoIDs {
		return nil, errors.New("programas demais anexados ao arquivo. Baixe de novo pelo site com menos programas")
	}
	return ids, nil
}
