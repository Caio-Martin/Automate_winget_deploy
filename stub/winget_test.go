package main

import (
	"archive/zip"
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func TestArgsDism(t *testing.T) {
	got := argsDism(`C:\t\w.msixbundle`, []string{`C:\t\a.appx`, `C:\t\b.appx`})
	want := []string{"/Online", "/Add-ProvisionedAppxPackage", `/PackagePath:C:\t\w.msixbundle`,
		`/DependencyPackagePath:C:\t\a.appx`, `/DependencyPackagePath:C:\t\b.appx`, "/SkipLicense", "/NoRestart"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%q", got)
	}
}

func TestArquiteturaWinget(t *testing.T) {
	for goarch, want := range map[string]string{"amd64": "x64", "arm64": "arm64", "386": "x86"} {
		if got := arquiteturaWinget(goarch); got != want {
			t.Errorf("%s: %s", goarch, got)
		}
	}
}

// Mesmo formato do DesktopAppInstaller_Dependencies.zip da release do winget.
func TestExtrairDependenciasSoDaArquitetura(t *testing.T) {
	dir := t.TempDir()
	zp := filepath.Join(dir, "d.zip")
	f, _ := os.Create(zp)
	z := zip.NewWriter(f)
	for _, n := range []string{"arm64/Microsoft.VCLibs.140.00_arm64.appx", "x64/Microsoft.VCLibs.140.00_x64.appx",
		"x64/Microsoft.WindowsAppRuntime.1.8_x64.appx", "x86/Microsoft.VCLibs.140.00_x86.appx", "x64/leia.txt"} {
		w, _ := z.Create(n)
		w.Write([]byte(n))
	}
	z.Close()
	f.Close()
	got, err := extrairDependencias(zp, dir, "x64")
	if err != nil || len(got) != 2 {
		t.Fatalf("%v %q", err, got)
	}
	for _, p := range got {
		if b, _ := os.ReadFile(p); string(b) != "x64/"+filepath.Base(p) {
			t.Errorf("conteudo errado em %s", p)
		}
	}
	if _, err := extrairDependencias(zp, dir, "riscv"); err == nil {
		t.Error("arquitetura sem pacote deveria falhar")
	}
}
