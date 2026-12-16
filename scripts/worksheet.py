"""Генерира PDF и договор за четене в mm. Python 3 + reportlab, Arial с кирилица."""
import json
import os
from pathlib import Path
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.graphics import renderPDF
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

root = Path(__file__).resolve().parents[1]
fonts = Path(os.environ.get("WORKSHEET_FONTS", "C:/Windows/Fonts"))
for font, name in [('Arial', 'arial.ttf'), ('Bold', 'arialbd.ttf')]:
    pdfmetrics.registerFont(TTFont(font, str(fonts / name)))
pdf = canvas.Canvas(str(root / 'public/ocr/SH-1060SE-v2.pdf'), pagesize=(297*mm, 210*mm), invariant=True)
pdf.setTitle('Работен лист • SH-1060SE • 02')
pdf.setAuthor('DieCut Stats')
pdf.scale(mm, mm)
layout = dict(code="SH-1060SE:V2", width=297, height=210, top=49, pitch=22,
              markers=[[11,11],[286,11],[286,199],[11,199]], header={}, row={})

def rect(x,y,w,h,fill=None,weight=.19):
    pdf.setLineWidth(weight)
    if fill is not None:
        pdf.setFillGray(fill)
    pdf.rect(x,210-y-h,w,h,stroke=int(fill is None),fill=int(fill is not None))
    pdf.setFillGray(0)

def text(x,y,value,size=2.65,bold=False,center=False):
    pdf.setFont('Bold' if bold else 'Arial',size)
    (pdf.drawCentredString if center else pdf.drawString)(x,210-y,value)

def boxes(key,x,y,count=1,w=3.45,h=6.6,gap=.58,check=False):
    target = layout['header'] if y < layout['top'] else layout['row']
    if key not in target:
        target[key]=[]
    for i in range(count):
        left=round(x+i*(w+gap),3)
        rect(left,y,w,h,weight=.23 if check else .16)
        if target is layout['header'] or y < layout['top']+layout['pitch']:
            target[key].append([left,y,w,h])

def choice(key,x,y,label,size=2.5):
    boxes(key,x,y,w=3.35,h=3.35,check=True)
    text(x+4.4,y+2.6,label,size)

for x,y in layout['markers']:
    rect(x-3.5,y-3.5,7,7,0)
    rect(x-2,y-2,4,4,1)
    rect(x-.95,y-.95,1.9,1.9,0)
text(19,14.4,'РАБОТЕН ЛИСТ',5.4,True)
text(68,14.4,'SH-1060SE',5.4)
text(114,14,'ЩАНЦОВАНЕ   /   02',2.8,True)
text(19,27.1,'Дата',3.3,True)
for x,n in [(31,2),(43,2),(55,4)]:
    boxes('date',x,22,n,w=4,h=7,gap=.75)
for x in [40.7,52.7]:
    text(x,28.7,'.',4,True)
text(87,27,'Смяна',3.3,True)
choice('shift',104,24,'1',3)
choice('shift',115,24,'2',3)
text(140,27,'Оператор',3.3,True)
choice('operator',164,24,'С.Г.',3)
choice('operator',182,24,'Г.И.',3)
text(237,15,'DIECUT STATS',3,True,True)
text(237,20,'OCR  /  V2',2.7,False,True)
qr=QrCodeWidget(layout['code'],barWidth=26,barHeight=26,barLevel='Q')
drawing=Drawing(26,26)
drawing.add(qr)
renderPDF.draw(drawing,pdf,251,210-32)
edges=[10,16,54,81,106,121,138,159,182,203,222,244,287]
heads=['№','Поръчка  /  Монтаж','Щанца №','Материал','Изделия\nна лист','Подготовка\nлисти','Подготовка\nвреме','Тираж\nлисти','Тираж\nвреме','Каширане','Сложност','Параметри']
rect(10,36,277,13,.92)
for i,title in enumerate(heads):
    for j,line in enumerate(title.split('\n')):
        text((edges[i]+edges[i+1])/2,(41.7 if '\n' in title else 43.5)+j*3.65,line,2.52,True,True)
for x in edges:
    rect(x-.105,36,.21,145,0)
for y in [36]+[49+22*i for i in range(7)]:
    rect(10,y-.14,277,.28,0)
for i in range(6):
    y=49+i*22
    text(13,y+12.1,str(i+1),3.7,True,True)
    boxes('order',17.2,y+7.7,6)
    text(41.8,y+12.1,'М',2.8,True)
    boxes('mount',45.3,y+7.7,2)
    boxes('prefix',55.25,y+7.7,w=4.1)
    boxes('die',60.4,y+7.7,5)
    for j,label in enumerate(['Х','К','МВ','В','М','Д']):
        choice('material',82.15+(j%3)*7.4,y+5.25+8*(j//3),label,2.25)
    boxes('items',107.65,y+7.7,3)
    boxes('setupSheets',123.7,y+7.7,3)
    for x,key in [(139.3,'setup'),(183.3,'run')]:
        boxes(key,x,y+7.7,2)
        text(x+9.2,y+12,':',3.8,True,True)
        boxes(key,x+10.9,y+7.7,2)
    boxes('sheets',160.7,y+7.7,5)
    for j,label in enumerate(['1-стр.','2-стр.']):
        choice('sides',205,y+5.25+8*j,label)
        choice('complexity',223.1,y+5.25+8*j,['Стандартна','Сложна'][j],2.35)
    for j,label in enumerate(['Нова щанца','Пертинакс','Палет','Ламинат','Отпадна','Само настр.']):
        choice('flags',245.4+21*(j%2),y+3.1+(j//2)*6.25,label,2.47)

text(19,187.8,'МАТЕРИАЛ',2.55,True)
text(41,187.8,'Х   Хартия        К   Картон        МВ   Микровелпапе        В   Велпапе        М   Мукава        Д   Друго',2.8)
text(19,194.2,'Попълвайте с тъмен химикал. Един знак в квадратче. Време в ЧЧ:ММ. Маркирайте избора с Х. При параметрите празно означава „Не“.',2.7)
text(19,199.3,'Без подготовка оставете двете полета за нея празни. При само настройка маркирайте „Само настр.“ и оставете тиражните полета празни.',2.7)
pdf.showPage()
pdf.save()
(root/'src/ocr/layout.json').write_text(json.dumps(layout,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
