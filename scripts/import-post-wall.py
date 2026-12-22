"""Rebuild post and composite wall catalogues from the SUCI handbook packages.

Usage: python3 scripts/import-post-wall.py /path/to/南瓷产品手册英文
Only the Python standard library is used. No external services are involved.
"""
import argparse
import base64
import json
import re
import shutil
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]
PUBLIC = SITE / "public" / "catalog"
DATA = SITE / "src" / "lib" / "catalog"

POST_FIELDS = {
    "Basic Insulation Level (kV)": "基本绝缘水平 (kV)",
    "IEC Post Insulator Designation": "IEC 支柱绝缘子型号",
    "Cat. No.": "产品目录号",
    "Ansi Technical Reference Number": "ANSI 技术参考编号",
    "Fig. No.": "图号",
    "Creepage Distance (mm)": "爬电距离 (mm)",
    "Creepage Distance (in)": "爬电距离 (in)",
    "Failing Load — Bending (kN)": "弯曲破坏负荷 (kN)",
    "Failing Load — Torsion (kN · m)": "扭转破坏负荷 (kN · m)",
    "Main Dimensions — H (mm)": "主要尺寸 — H (mm)",
    "Main Dimensions — Φ D (mm)": "主要尺寸 — Φ D (mm)",
    "Top — a1 (mm)": "上端 — a1 (mm)",
    "Top — Φ d1 (mm)": "上端 — Φ d1 (mm)",
    "Bottom — a2 (mm)": "下端 — a2 (mm)",
    "Bottom — Φ d2 (mm)": "下端 — Φ d2 (mm)",
    "Impulse Withstand Voltage (kV)": "冲击耐受电压 (kV)",
    "Wet Operation Impulse Withstand Voltage (kV)": "湿操作冲击耐受电压 (kV)",
    "Wet Power Frequency Withstand Voltage (kV)": "湿工频耐受电压 (kV)",
    "Net Weight, Each, Approx (kg.)": "单件净重，约 (kg)",
    "Net Weight, Each, Approx. (kg.)": "单件净重，约 (kg)",
    "Net Weight, Each, Approx. (lb.)": "单件净重，约 (lb)",
    "Cantilever Strength, Upright/Underhung (lb.)": "直立／倒挂悬臂强度 (lb)",
    "Tensile Strength (lb.)": "拉伸强度 (lb)",
    "Torsion Strength (in-lb.)": "扭转强度 (in-lb)",
    "Compression Strength (lb.)": "压缩强度 (lb)",
    "Impulse Flashover Voltage, Positive (kV)": "正极性冲击闪络电压 (kV)",
    "Withstand Voltage — Low Frequency, Wet (kV)": "低频湿耐受电压 (kV)",
    "Withstand Voltage — Impulse (kV)": "冲击耐受电压 (kV)",
    "Radio-Influence Voltage Data — Test Voltage, Rms to Ground (kV)": "无线电干扰电压 — 对地试验电压有效值 (kV)",
    "Radio-Influence Voltage Data — Maximum RIV at 1000 kHz (μV)": "无线电干扰电压 — 1000 kHz 时最大 RIV (μV)",
    "Top — Bolt Circle Diameter — a1 (in)": "上端 — 螺栓分布圆直径 a1 (in)",
    "Top — (4) Tapped Holes — d1 (in)": "上端 — 4 个螺纹孔 d1 (in)",
    "Bottom — Bolt Circle Diameter — a2 (in)": "下端 — 螺栓分布圆直径 a2 (in)",
    "Bottom — (4) Tapped Holes — d2 (in)": "下端 — 4 个螺纹孔 d2 (in)",
    **{f"Composition — {i}": f"组成（第 {i} 行）" for i in range(1, 5)},
    **{f"Height — {h} (in)": f"高度 — {h} (in)" for h in ["H", "h1", "h2", "h3", "h4"]},
    **{f"Shed Diameter — {d} (in)": f"伞径 — {d} (in)" for d in ["D", "D1", "D2", "D3", "D4"]},
}

VIEWS = {
    "photo": ("Series photograph", "系列实物图"),
    "main": ("Dimensional drawing", "主尺寸图"),
    "round": ("Round flange", "圆法兰"),
    "square": ("Square flange", "方法兰"),
    "terminal": ("Terminal", "接线端子"),
    "a": ("View A", "A 向视图"),
    "b": ("View B", "B 向视图"),
    "wall": ("Wall opening", "墙孔"),
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def slug(value):
    return re.sub("[^a-z0-9]+", "-", value.lower()).strip("-")


def pair(en, zh):
    return dict(en=en, zh=zh)


def handbook(root, category, name):
    (PUBLIC / category).mkdir(parents=True, exist_ok=True)
    shutil.copyfile(root / "网站上传_20261007" / name, PUBLIC / category / name)
    return f"/catalog/{category}/{name}"


def post_images(source):
    # The v5 HTML bundles the final crops, including the replacement for Fig. 6.
    # Some JSON source paths still refer to a previous build on another machine.
    html = next(source.glob("*.html")).read_text(encoding="utf-8")
    images = {}
    for tag in re.findall(r'<img [^<>]*data-kind="drawing"[^<>]*>', html):
        path = re.search(r'data-source-path="([^"]+)"', tag)[1]
        data = re.search(r'src="data:image/png;base64,([^"]+)"', tag)[1]
        name = Path(path).name
        payload = base64.b64decode(data, validate=True)
        assert images.setdefault(name, payload) == payload, path
    return images


def posts(root):
    source = root / "SUCI_Post_完整手册_v5"
    pdf = handbook(root, "post", "SUCI_Porcelain_Post_Insulators_download.pdf")
    images = post_images(source)
    data = source / "data"
    pages = {}
    drawing_pages = {}
    for page in read(data / "page_mapping.json"):
        for path in page["figures"]:
            drawing_pages.setdefault(Path(path).name, []).append(page["page"])
        for i in page["columns"]:
            key = (page["source_id"], i)
            assert key not in pages
            pages[key] = page["page"]

    series = {}
    for batch in "abc":
        for table in read(data / f"batch_{batch}.json"):
            if not table["columns"]:  # Drawing-only appendix
                continue
            rows = table["rows"]
            labels = [row["label"] for row in rows]
            family = table["standard"].split()[0]
            iec = family == "IEC"
            if iec:
                labels.insert(1, "IEC Post Insulator Designation")
            columns = [
                pair(label.replace("Ansi ", "ANSI ").replace("Composition — ", "Composition · row "),
                     POST_FIELDS[label])
                for label in labels
            ]
            fig_paths = {f["label"]: Path(f["path"]).name for f in table["figures"]}
            for i, model in enumerate(table["columns"]):
                values = [row["values"][i] for row in rows]
                bil, cat = values[:2]
                if iec:
                    values.insert(1, model)
                else:
                    assert model == cat
                # One physical table can contain several BIL levels. Use the
                # manual's contents group, but keep a stable source column ID.
                key = (family, bil)
                if key not in series:
                    series[key] = dict(
                        id=f"post-{family.lower()}-{slug(bil)}",
                        en=f"{bil} kV BIL · Station Post Insulators",
                        zh=f"{bil} kV BIL · 电站支柱绝缘子",
                        standard=table["standard"], pdf=pdf, language="en",
                        columns=columns, media=[], records=[],
                        highlights=[2, 4, 5, 7] if iec else [0, 4, 5, labels.index("Height — H (in)")],
                    )
                group = series[key]
                assert group["columns"] == columns
                fig = values[labels.index("Fig. No.")]
                name = fig_paths[f"Fig. {fig}"]
                (PUBLIC / "post" / name).write_bytes(images[name])
                page = pages.pop((table["id"], i))
                drawing = dict(src=f"/catalog/post/{name}", kind="drawing", en=f"Fig. {fig}", zh=f"图 {fig}")
                if page not in drawing_pages[name]:
                    # The final five ANSI records refer to the following page.
                    assert page == 46 and drawing_pages[name] == [47]
                    drawing.update(pair(f"Fig. {fig} · p. 47", f"图 {fig} · 第 47 页"))
                if drawing not in group["media"]:
                    group["media"].append(drawing)
                record = dict(id=f"post-{table['id']}-c{i+1}-{slug(cat)}", model=model,
                              page=page, values=values, media=[drawing])
                if values[2] not in ("", "—", "-"):
                    record["aliases"] = [values[2]]
                if cat == "36966A":
                    record["note"] = pair(
                        "Two IEC designations share this catalogue number. Specify both when ordering.",
                        "手册中两个 IEC 型号共用此目录号，订货时请同时注明型号和目录号。")
                if cat in ("36908", "36953A"):
                    record["note"] = pair(
                        f"The table lists a bending failing load of {values[5]} kN. Please confirm before ordering.",
                        f"原表弯曲破坏负荷为 {values[5]} kN，订货前请确认。")
                group["records"].append(record)

    assert not pages
    contents = read(data / "contents_mapping.json")
    assert list(series) == [(c["family"], c["bil"]) for c in contents]
    for group, entry in zip(series.values(), contents):
        assert {r["page"] for r in group["records"]} <= set(entry["pages"])
    return list(series.values())


def wall_column(field):
    def label(lang):
        parts = [field[f"group_{lang}"].replace(" > ", " / "), field[f"label_{lang}"]]
        text = " — ".join(filter(None, parts))
        if field["symbol_raw"]:
            text += " " + field["symbol_raw"]
        if field["unit_raw"]:
            text += f" ({field['unit_raw']})"
        return text
    return pair(label("en"), label("zh"))


def wall_note(sp, legacy):
    notes = [pair(f"Formerly {legacy[0]}.", f"原型号为 {legacy[0]}。")]
    if sp == 7:
        notes = [pair(
            f"The source lists the former type as {legacy[0]} in Chinese and {legacy[1]} in English.",
            f"原稿中文旧型号为 {legacy[0]}，英文旧型号为 {legacy[1]}。")]
    if sp in (5, 10, 11, 12):
        notes.append(pair("Please confirm terminal hole designations against the latest drawing.",
                          "接线端子孔代号请以最新确认图纸为准。"))
    if sp in (5, 6):
        notes.append(pair("The table omits flange hole sizes.", "表内未列法兰孔尺寸。"))
    if sp in (7, 8, 9):
        notes.append(pair("Please confirm flange and CT mounting details when enquiring.",
                          "询价时请确认法兰和电流互感器安装尺寸。"))
    if sp == 13:
        notes.append(pair("Linear dimensions are in mm. The extra “1250” in the source header is unassigned.",
                          "线性尺寸单位为 mm。原稿表头另有一个“1250”，归属未明。"))
    return pair(" ".join(n["en"] for n in notes), "".join(n["zh"] for n in notes))


def walls(root):
    source = root / "SUCI_Composite_Dry_Type_Wall_Bushing_完整手册_v1"
    pdf = handbook(root, "wall", "SUCI_Composite_Dry-Type_Wall_Bushings_download.pdf")
    data = source / "data"
    series = []
    for page in read(data / "page_mapping.json"):
        sp = page["source_pdf_page"]
        prefix = "sample" if sp in (7, 10) else "page"
        original = read(data / f"{prefix}_p{sp}.json")
        table = original["table"]
        assert [r["id"] for r in table["records"]] == page["records"]
        columns = [wall_column(field) for field in table["fields"]]
        voltage = table["records"][0]["values"][1]
        if sp <= 6:
            construction, en, zh = "integrated", "Integrated Dry-Type Wall Bushing", "干式一体化穿墙套管"
        elif sp <= 9:
            construction, en, zh = "through", "Dry-Type Through-Wall Bushing", "干式贯穿式穿墙套管"
        else:
            construction, en, zh = "dry", "Dry-Type Wall Bushing", "干式穿墙套管"
        legacy = list(dict.fromkeys(re.split("[:：]", original[key])[-1].strip()
                                    for key in ("legacy_zh_raw", "legacy_en_raw")))
        group = dict(
            id=f"wall-{construction}-{slug(voltage)}",
            en=f"{voltage} kV · {en}", zh=f"{voltage} kV · {zh}",
            standard="FCRG-L" if sp <= 9 else "FCRG", pdf=pdf, language="en",
            note=wall_note(sp, legacy), media=[], columns=columns,
            highlights=[1, 2, 8, len(columns) - 2], records=[],
        )
        # The photo and dimensional views belong to all three current options.
        for asset in [f"photo_p{sp}", *page["views"]]:
            photo = asset.startswith("photo_")
            label = "photo" if photo else asset.split("_")[-1]
            name = f"{asset}.png"
            shutil.copyfile(source / "assets" / name, PUBLIC / "wall" / name)
            group["media"].append(dict(src=f"/catalog/wall/{name}", kind="photo" if photo else "drawing",
                                       **pair(*VIEWS[label])))
        for row in table["records"]:
            model = row["model_raw"]
            assert row["values"][:2] == [model, voltage]
            group["records"].append(dict(
                id=f"wall-{row['id']}-{slug(model)}", model=model, page=page["page"],
                values=row["values"], aliases=legacy,
            ))
        series.append(group)
    return series


def save(category, groups, counts):
    ids = []
    rows = []
    for group in groups:
        ids.append(group["id"])
        assert len(set(group["highlights"])) == 4 and group["media"]
        assert all(c["en"] and c["zh"] for c in group["columns"])
        for row in group["records"]:
            ids.append(row["id"])
            rows.append(row)
            assert len(row["values"]) == len(group["columns"])
            assert all(isinstance(v, str) for v in row["values"])
            assert all(row["values"][i] for i in group["highlights"])
    assert all(re.fullmatch(category + r"-[a-z0-9-]+", item) for item in ids)
    assert len(set(ids)) == len(ids)
    actual = (len(groups), len(rows), sum(len(row["values"]) for row in rows))
    print(category, "series, records, values:", actual)
    assert actual == counts
    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / f"{category}.json").write_text(json.dumps(groups, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    root = parser.parse_args().source
    save("post", posts(root), (39, 290, 5289))
    save("wall", walls(root), (10, 30, 612))
