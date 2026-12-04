import sys; from PIL import Image
D="/Users/joris/Documents/Dev/Projects/01:: clients/members-fitting-room-demo/visual-match/passes/realism/"; d=sys.argv[1]
R=Image.open(D+"../../../renders/reference/ref_front_side_back.jpg").convert("RGB"); B=Image.open(D+d+"/front.png").convert("RGB"); S=Image.open(D+d+"/side.png").convert("RGB")
o=Image.new("RGB",(1600,1800))
for i,(im,box) in enumerate([(R,(215,20,390,220)),(B,(525,30,1050,630)),(R,(730,20,930,220)),(S,(330,60,930,660))]): o.paste(im.crop(box).resize((790,890),Image.LANCZOS),((i%2)*800,(i//2)*900))
o.save(sys.argv[2])
