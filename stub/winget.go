package main

// Partes da instalacao do winget que nao dependem do Windows (testadas no CI).

import (
	"archive/zip"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// arquiteturaWinget e o nome da pasta no DesktopAppInstaller_Dependencies.zip.
func arquiteturaWinget(goarch string) string {
	switch goarch {
	case "arm64":
		return "arm64"
	case "386":
		return "x86"
	}
	return "x64"
}

// extrairDependencias tira do zip so os pacotes da arquitetura pedida.
func extrairDependencias(zipPath, pasta, arq string) ([]string, error) {
	z, err := zip.OpenReader(zipPath)
	if err != nil {
		return nil, err
	}
	defer z.Close()
	var saida []string
	for _, f := range z.File {
		nome := strings.ReplaceAll(f.Name, "\\", "/")
		if !strings.HasPrefix(nome, arq+"/") || f.FileInfo().IsDir() {
			continue
		}
		ext := strings.ToLower(filepath.Ext(nome))
		if ext != ".appx" && ext != ".msix" {
			continue
		}
		destino := filepath.Join(pasta, filepath.Base(nome))
		r, err := f.Open()
		if err != nil {
			return nil, err
		}
		w, err := os.Create(destino)
		if err == nil {
			_, err = io.Copy(w, r)
			w.Close()
		}
		r.Close()
		if err != nil {
			return nil, err
		}
		saida = append(saida, destino)
	}
	if len(saida) == 0 {
		return nil, fmt.Errorf("nenhuma dependência para %s no pacote do winget", arq)
	}
	return saida, nil
}

// argsDism monta a linha do dism (separada para o teste).
func argsDism(pacote string, deps []string) []string {
	a := []string{"/Online", "/Add-ProvisionedAppxPackage", "/PackagePath:" + pacote}
	for _, d := range deps {
		a = append(a, "/DependencyPackagePath:"+d)
	}
	return append(a, "/SkipLicense", "/NoRestart")
}
