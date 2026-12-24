"""rows_*.txt и eq.bin -> docs/data.json, docs/eq.bin. Запуск: python3 pack3.py <папка с rows> <папка docs>"""
import sys, glob, os, json, struct
src, out = sys.argv[1:3]
data = {}
for an in (0, 1):
    for bf in (100, 130, 170):
        d = data[f"{an}_{bf}"] = {}
        for fn in sorted(glob.glob(f"{src}/rows_{an}_{bf}_*.txt")):
            for line in open(fn):
                k, *v = line.split()
                d[k] = v[0] if len(v) == 1 else v
json.dump(data, open(f"{out}/data.json", "w"), separators=(",", ":"))
E_ = struct.unpack(f"{169*169}f", open(f"{src}/eq.bin", "rb").read()[:169*169*4])
with open(f"{out}/eq.bin", "wb") as f:      # верхний треугольник, uint16
    for i in range(169):
        for j in range(i + 1, 169):
            f.write(struct.pack("<H", round(E_[i*169+j] * 65535)))
print({k: len(v) for k, v in data.items()}, os.path.getsize(f"{out}/data.json"))
