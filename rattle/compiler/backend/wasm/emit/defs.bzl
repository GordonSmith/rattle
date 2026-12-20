# Copyright 2026 Anthropic PBC
# SPDX-License-Identifier: Apache-2.0

"""A test of the Wasm modules that //compiler/backend/wasm makes of a crate's source."""

load("//bazel:antt.bzl", "AnttLibraryInfo")

_SourcesInfo = provider(
    doc = "A crate and all the crates below it.",
    fields = {
        "files": "A depset of their source Files.",
        "words": "A depset with NAME=ROOT,DEPENDENCY.. for each, with dependencies first.",
    },
)

def _gather_impl(target, ctx):
    deps = ctx.rule.attr.deps
    word = ",".join(["%s=%s" % (target.label.name, ctx.rule.file.root.short_path)] + [dep.label.name for dep in deps])
    return _SourcesInfo(
        files = depset([ctx.rule.file.root] + ctx.rule.files.srcs, transitive = [dep[_SourcesInfo].files for dep in deps]),
        words = depset([word], transitive = [dep[_SourcesInfo].words for dep in deps], order = "postorder"),
    )

_gather = aspect(implementation = _gather_impl, attr_aspects = ["deps"])

def _wasm_test_impl(ctx):
    info = ctx.attr.crate[_SourcesInfo]
    crates, paths, script = [ctx.actions.declare_file(ctx.label.name + it) for it in [".crates", ".paths", ".sh"]]
    ctx.actions.write(crates, "\n".join(info.words.to_list()) + "\n")
    ctx.actions.write(paths, "\n".join([it.short_path for it in info.files.to_list()]) + "\n")

    listing, emit, native, calls = ctx.executable._listing, ctx.executable._emit, ctx.executable.native, ctx.file._calls
    antt, lay_out, translate, model = ctx.executable._antt, ctx.file._lay_out, ctx.file._translate, ctx.attr._model
    model = model[AnttLibraryInfo]
    names = {
        "{antt}": antt.short_path,
        "{calls}": calls.short_path,
        "{crate}": ctx.attr.crate.label.name,
        "{crates}": crates.short_path,
        "{emit}": emit.short_path,
        "{lay_out}": lay_out.short_path,
        "{layout}": " ".join(model.layout.to_list()),
        "{listing}": listing.short_path,
        "{model}": model.folder,
        "{native}": native.short_path,
        "{paths}": paths.short_path,
        "{translate}": translate.short_path,
    }
    ctx.actions.expand_template(template = ctx.file.script, output = script, substitutions = names, is_executable = True)
    files = [crates, paths, listing, emit, native, calls, antt, lay_out, translate]
    runfiles = ctx.runfiles(files, transitive_files = depset(transitive = [info.files, model.sources]))
    runfiles = runfiles.merge(ctx.attr._antt[DefaultInfo].default_runfiles)
    return [DefaultInfo(executable = script, runfiles = runfiles)]

wasm_test = rule(
    doc = """In the script, {crate} is the crate's name, {crates} names a list of the arguments of `listing mir`,
    {paths} one of the source files, and {listing} and {emit} the programs that make MIR of the sources and a module
    of the MIR. Both are built from this checkout, so they agree on the format of MIR. {native} is a native program
    that makes the same calls, to compare with, and {calls} the script calls.mjs, which runs calls in Node.
    {translate} is model.mjs, which writes the calls as theorems of the AnTT Wasm model, whose folder is {model}.
    {lay_out} places the model and the libraries below it with the words {layout}, and {antt} checks the theorems.""",
    implementation = _wasm_test_impl,
    attrs = {
        "crate": attr.label(aspects = [_gather], mandatory = True),
        "native": attr.label(cfg = "target", executable = True, mandatory = True),
        "script": attr.label(allow_single_file = True, mandatory = True),
        # With cfg = "exec", Bazel would build antt's crates a second time.
        "_antt": attr.label(default = "@antt_src//:antt", cfg = "target", executable = True),
        "_calls": attr.label(default = "//compiler/backend/wasm/emit:calls.mjs", allow_single_file = True),
        "_emit": attr.label(default = "//compiler/backend/wasm/emit:wasm_emit", cfg = "target", executable = True),
        "_lay_out": attr.label(default = "//bazel:lay_out.sh", allow_single_file = True),
        "_listing": attr.label(default = "//compiler/cli/listing", cfg = "target", executable = True),
        "_model": attr.label(default = "//compiler/backend/wasm/model", providers = [AnttLibraryInfo]),
        "_translate": attr.label(default = "//compiler/backend/wasm/emit:model.mjs", allow_single_file = True),
    },
    test = True,
)
