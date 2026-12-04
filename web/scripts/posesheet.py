import sys; from PIL import Image,ImageDraw
d,size,out=sys.argv[1:4]; g=float(sys.argv[4]) if len(sys.argv)>4 else 1; P=sys.argv[5].split(",") if len(sys.argv)>5 else ["idle","fwd","up","side","cross","back","release"]; V=["front","left","back","right"]; w=480; o=Image.new("RGB",(w*4,w*len(P)),"white"); dr=ImageDraw.Draw(o)
for r,p in enumerate(P):
    for c,v in enumerate(V): o.paste(Image.open(f"{d}/{size}_{p}_{v}.jpg").resize((w,w)).point(lambda x:min(255,int(x*g))),(c*w,r*w)); dr.text((c*w+8,r*w+8),f"{size} {p} {v}",fill="red")
o.save(out,quality=92)
