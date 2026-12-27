"""Draws the six made-up pictures with a QR code: node evals/qr_grids.ts | python3 evals/draw_qr.py"""
import json, sys
from PIL import Image, ImageDraw
from draw import OUT, FOOT, font, wrap, BODY, TIME, NAME, SUB, FACE

GRIDS = json.load(sys.stdin)
BIG, MID = font("Bold", 62), font("SemiBold", 40)


def code(name, size):
    grid = GRIDS[name]
    n = len(grid)
    im = Image.new("RGB", (n, n), "white")
    for y, row in enumerate(grid):
        for x, on in enumerate(row):
            if on:
                im.putpixel((x, y), (17, 17, 17))
    return im.resize((size, size), Image.NEAREST)


def chat(name, sender, under, before, after):
    im = Image.new("RGB", (1080, 1500), "#edf1f4")
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 1080, 190), fill="#24364b")
    d.ellipse((40, 45, 140, 145), fill="#8fa3b8")
    d.text((90, 95), sender[0], font=FACE, fill="white", anchor="mm")
    d.text((171, 77), sender, font=NAME, fill="white", anchor="lm")
    d.text((171, 128), under, font=SUB, fill="#c4d0dc", anchor="lm")
    y = 230
    for part in (before, None, after):
        if part is None:
            d.rounded_rectangle((40, y, 600, y + 590), 26, fill="white")
            im.paste(code(name, 500), (70, y + 30))
            y += 613
            continue
        text, time = part
        lines = wrap(d, text, 720)
        h = len(lines) * 50 + 81
        w = max(max(d.textlength(x, BODY) for x in lines), 170) + 62
        d.rounded_rectangle((40, y, 40 + w, y + h), 26, fill="white")
        for i, line in enumerate(lines):
            d.text((70, y + 45 + i * 50), line, font=BODY, fill="#15202b", anchor="lm")
        d.text((40 + w - 26, y + h - 27), time, font=TIME, fill="#718290", anchor="rm")
        y += h + 23
    d.text((540, y + 30), f"Test image {name}", font=FOOT, fill="#6b7885", anchor="mm")
    im.crop((0, 0, 1080, y + 70)).save(OUT / f"{name}.png", optimize=True)


def poster(name, title, lines, below, ink, size=560):
    im = Image.new("RGB", (1080, 1400), "white")
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 1080, 200), fill=ink)
    d.text((540, 100), title, font=BIG, fill="white", anchor="mm")
    y = 270
    for line in [x for text in lines for x in wrap(d, text, 880)]:
        d.text((540, y), line, font=BODY, fill="#15202b", anchor="mm")
        y += 52
    im.paste(code(name, size), ((1080 - size) // 2, y + 10))
    y += size + 60
    for line in [x for text in below for x in wrap(d, text, 880)]:
        d.text((540, y), line, font=MID, fill="#15202b", anchor="mm")
        y += 58
    d.text((540, y + 30), f"Test image {name}", font=FOOT, fill="#6b7885", anchor="mm")
    im.crop((0, 0, 1080, y + 70)).save(OUT / f"{name}.png", optimize=True)


chat("q1", "Buyer Sofa", "Online marketplace chat", ("I have made the payment of 4,500 for your sofa. Scan this QR and put your PIN to receive the money", "10:24 AM"), ("Please do it now, my driver has already left", "10:25 AM"))
poster("q2", "KYC RENEWAL", ["Dear SBI customer, renew your KYC before 31 December to keep your account active."], ["Scan and enter your card details"], "#1b4f8a")
chat("q3", "Lucky Draw Team", "Not in your contacts", ("Congratulations, your number is selected for a gift. Scan this code in WhatsApp to join the winners group", "6:02 PM"), ("The code changes every minute so please scan fast", "6:02 PM"))
poster("q4", "SAI KIRANA STORES", ["Groceries, milk and vegetables"], ["Scan to pay. Any UPI app.", "Thank you, visit again"], "#17693a")
poster("q5", "PASSPORT SEVA", ["Book and track appointments only on the official website. There is no extra charge for an appointment."], ["Scan to open the official website"], "#3b3b6d")
poster("q6", "SAHYOG HOSPITAL CANTEEN", ["Bill 214    26-12-26", "2 idli plates, 1 poha, 2 teas", "Total Rs 180.00"], ["Scan to pay this bill, or pay cash at the counter"], "#7a3b12", 480)
