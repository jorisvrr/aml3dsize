import sys; from PIL import Image
# refsheet.py <out> <dir> [<dir2>...]: reference row, then one row per directory (front, side, back)
R=Image.open("../../renders/reference/ref_front_side_back.jpg").convert("RGB"); X=[(0,570),(578,1148),(1146,1716)]; K=2
rows=[[R.crop((a,0,b,914)).resize((570*K,914*K),Image.LANCZOS) for a,b in X]]+[[Image.open(d+"/%s.png"%v).convert("RGB").resize((570*K,914*K),Image.LANCZOS) for v in("front","side","back")] for d in sys.argv[2:]]
s=Image.new("RGB",(570*K*3,914*K*len(rows)))
for j,r in enumerate(rows):
    for i,im in enumerate(r): s.paste(im,(570*K*i,914*K*j))
s.save(sys.argv[1])
