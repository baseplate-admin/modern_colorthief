use std::{path::Path, process};

use swc_common::{FileName, GLOBALS, Mark, SourceMap, sync::Lrc};
use swc_ecma_codegen::{Config as EmitConfig, Emitter, text_writer::JsWriter};
use swc_ecma_parser::{Parser, StringInput, Syntax, TsSyntax, lexer::Lexer};
use swc_ecma_transforms_typescript::{Config, typescript};
use swc_ecma_visit::swc_ecma_ast::{Pass, Program};

fn main() {
    println!("cargo:rerun-if-changed=src/helper.ts");

    let helper_path = Path::new("src/helper.ts");
    if !helper_path.exists() {
        eprintln!("error: src/helper.ts not found");
        process::exit(1);
    }

    let helper_source = std::fs::read_to_string(helper_path).expect("read src/helper.ts");
    let emitted = GLOBALS.set(&Default::default(), || {
        let cm: Lrc<SourceMap> = Default::default();
        let fm = cm.new_source_file(FileName::Custom("helper.ts".into()).into(), helper_source);
        let lexer = Lexer::new(
            Syntax::Typescript(TsSyntax::default()),
            Default::default(),
            StringInput::from(&*fm),
            None,
        );
        let mut parser = Parser::new_from(lexer);
        let module = parser.parse_module().expect("parse src/helper.ts");

        let unresolved_mark = Mark::fresh(Mark::root());
        let top_level_mark = Mark::fresh(Mark::root());
        let mut stripper = typescript(Config::default(), unresolved_mark, top_level_mark);
        let mut program = Program::Module(module);
        stripper.process(&mut program);

        let mut output = Vec::new();
        let mut emitter = Emitter {
            cfg: EmitConfig::default(),
            comments: None,
            cm: cm.clone(),
            wr: JsWriter::new(cm, "\n", &mut output, None),
        };
        emitter
            .emit_program(&program)
            .expect("emit helper JavaScript");
        String::from_utf8(output).expect("helper output is valid UTF-8")
    });

    let out_dir = std::env::var("OUT_DIR").expect("Cargo sets OUT_DIR");
    std::fs::write(Path::new(&out_dir).join("helper.js"), emitted)
        .expect("write transpiled helper");
}
