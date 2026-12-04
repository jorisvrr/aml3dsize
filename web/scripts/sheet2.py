import sys; from PIL import Image,ImageDraw
d,o,tags,views,w=sys.argv[1],sys.argv[2],sys.argv[3].split(","),sys.argv[4].split(","),int(sys.argv[5]); g=float(sys.argv[6]) if len(sys.argv)>6 else 1
S=Image.new("RGB",(w*len(tags),w*len(views)),"white"); D=ImageDraw.Draw(S)
for r,v in enumerate(views):
    for c,t in enumerate(tags):
        im=Image.open(f"{d}/{t}_{v}.png").convert("RGB"); s=min(w/im.width,w/im.height); im=im.resize((int(im.width*s),int(im.height*s)),Image.LANCZOS); S.paste(im.point(lambda x:min(255,int(x*g))),(c*w+(w-im.width)//2,r*w)); D.text((c*w+6,r*w+6),f"{t} {v}",fill="red")
S.save(o)
