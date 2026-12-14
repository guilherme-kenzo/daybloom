fn main() {
    tauri_build::build();
    if std::env::var("CARGO_CFG_TARGET_OS").unwrap() == "macos" {
        use std::process::Command;
        let dir = std::env::var("OUT_DIR").unwrap();
        let arch = if std::env::var("CARGO_CFG_TARGET_ARCH").unwrap() == "aarch64" {
            "arm64"
        } else {
            "x86_64"
        };
        let target = format!("{}-apple-macosx11.0", arch);
        println!("cargo:rerun-if-changed=Dictation.swift");
        println!("cargo:rerun-if-changed=Info.plist");
        let swift = Command::new("xcrun")
            .args(["--find", "swiftc"])
            .output()
            .unwrap();
        let bin = std::path::Path::new(std::str::from_utf8(&swift.stdout).unwrap().trim());
        let lib = bin
            .parent()
            .unwrap()
            .parent()
            .unwrap()
            .join("lib/swift/macosx");
        let sdk = Command::new("xcrun")
            .arg("--show-sdk-path")
            .output()
            .unwrap();
        assert!(Command::new(bin)
            .args(["-sdk", std::str::from_utf8(&sdk.stdout).unwrap().trim()])
            .args([
                "-target",
                &target,
                "-parse-as-library",
                "-O",
                "-emit-library",
                "-static",
                "Dictation.swift",
                "-o",
                &format!("{}/libdictation.a", dir)
            ])
            .status()
            .unwrap()
            .success());
        println!("cargo:rustc-link-search=native={dir}");
        println!("cargo:rustc-link-search=native={}", lib.display());
        println!("cargo:rustc-link-search=native=/usr/lib/swift");
        println!("cargo:rustc-link-lib=static=dictation");
        println!("cargo:rustc-link-arg=-Wl,-rpath,/usr/lib/swift");
    }
}
