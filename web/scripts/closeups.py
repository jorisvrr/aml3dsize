import sys; from PIL import Image
d,o=sys.argv[1:3]; f,s,b=[Image.open(f"{d}/{v}.png").convert("RGB") for v in("front","side","back")]
B=[(f,(250,650,1270,1250)),(b,(280,650,1300,1250)),(f,(330,1550,1350,2150)),(s,(250,1500,1270,2100)),(f,(60,1500,700,1876)),(f,(250,2130,1270,2730))]
S=Image.new("RGB",(2040,1800))
for i,(im,x) in enumerate(B): S.paste(im.crop(x).resize((1020,600),Image.LANCZOS),((i%2)*1020,(i//2)*600))
S.save(o)
