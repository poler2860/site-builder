# Development shell for Site Builder. Enter it with `nix-shell`, then `npm install`.
{
  # nixos-26.11, pinned so everyone gets the same tools.
  pkgs ? import (fetchTarball {
    url = "https://github.com/NixOS/nixpkgs/archive/58ac2f0e900fb9d4929b18f4e4c5864aeabeb978.tar.gz";
    sha256 = "0ak3ljpbbpr1k4wik4v9ippkn66am1wxyvmpn1g6jsmparxs933i";
  }) { },
}:

let
  # Keep in step with "electron" in package.json. To update: change the version, then copy
  # the two hashes from node_modules/electron/checksums.json (electron-v<version>-linux-*.zip).
  electronVersion = "45.6.1";
  electronZip =
    {
      x86_64-linux = {
        arch = "x64";
        sha256 = "c0970f342bf3d1483195437015f1bb0d319478f6c3d210d538ed21e4222f6a3c";
      };
      aarch64-linux = {
        arch = "arm64";
        sha256 = "1943c907c218ad10579a0cab7b2a0e19c4ad3c3c0206f571de58b1cdba536213";
      };
    }
    .${pkgs.stdenv.hostPlatform.system}
      or (throw "shell.nix supports x86_64-linux and aarch64-linux only");

  # The official Electron build, with its library paths patched by nixpkgs so that it runs
  # without any system GTK, NSS, etc.
  electron = pkgs.electron_45-bin.overrideAttrs {
    version = electronVersion;
    src = pkgs.fetchurl {
      url = "https://github.com/electron/electron/releases/download/v${electronVersion}/electron-v${electronVersion}-linux-${electronZip.arch}.zip";
      inherit (electronZip) sha256;
    };
  };

  packageJson = builtins.fromJSON (builtins.readFile ./package.json);
in
assert pkgs.lib.assertMsg (packageJson.devDependencies.electron == electronVersion)
  "shell.nix has Electron ${electronVersion} but package.json has ${packageJson.devDependencies.electron}: update shell.nix";

pkgs.mkShell {
  packages = [
    pkgs.nodejs_26
    # npm run dist:linux (pacman package)
    pkgs.fpm
    pkgs.libarchive # bsdtar
  ];

  # Use the Electron above instead of the one npm downloads.
  ELECTRON_OVERRIDE_DIST_PATH = "${electron}/bin"; # electron package, Playwright
  ELECTRON_EXEC_PATH = "${electron}/bin/electron"; # electron-vite

  # electron-builder: use fpm from this shell, not its own download.
  USE_SYSTEM_FPM = "true";

  # Electron's sandbox needs unprivileged user namespaces, which some systems block (Ubuntu
  # 24.04+ does by default). There Electron refuses to start, so turn its sandbox off, in this
  # shell only. Packaged builds are not affected.
  shellHook = ''
    if ! ${pkgs.util-linux}/bin/unshare --user --map-root-user ${pkgs.coreutils}/bin/true 2>/dev/null; then
      export ELECTRON_DISABLE_SANDBOX=1
      echo "shell.nix: this system blocks user namespaces, so Electron runs without its sandbox in this shell." >&2
    fi
  '';
}
