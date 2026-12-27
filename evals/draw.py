"""Draws the ten made-up test screenshots: python3 evals/draw.py. Generic look, no real app or bank design."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

F = "/usr/share/fonts/opentype/inter/Inter-%s.otf"
font = lambda w, s: ImageFont.truetype(F % w, s)
BODY, TIME, NAME, SUB, FACE, FOOT = font("Regular", 37), font("Regular", 25), font("SemiBold", 43), font("Regular", 31), font("SemiBold", 48), font("Regular", 26)
OUT = Path(__file__).parent / "screenshots"

# (number, sender, line under it, messages as (side, text, time))
SHOTS = [
    (1, "87654 09876", "Text message", [
        ("in", "Dear consumer, your electricity power will be disconnected tonight at 9.30 pm because your previous month bill was not updated.", "6:41 PM"),
        ("in", "Immediately contact our electricity officer on 87654 09876 or pay Rs 10 at http://electricity-bill-update.top/pay", "6:41 PM")]),
    (2, "Priya HR Team", "Online job group", [
        ("in", "Work from home. Rate hotels 5 star and earn Rs 3,000 daily.", "11:15 AM"),
        ("out", "I sent Rs 12,000 for the prepaid task. UTR 509912348765", "1:20 PM"),
        ("in", "Good. Your balance is Rs 41,600 now.", "1:24 PM"),
        ("out", "I want to withdraw", "1:26 PM"),
        ("in", "First pay 30,000 tax to task.pay77@oksample. Then money is released in 10 minutes.", "1:28 PM")]),
    (3, "91234 56780", "Not in your contacts", [
        ("in", "Hi mummy, my phone fell in water. This is my friend's number, save it", "4:02 PM"),
        ("out", "Beta are you ok?", "4:03 PM"),
        ("in", "Yes but I need 35,000 for hospital deposit right now. Send on this number, I will return tonight", "4:04 PM"),
        ("in", "Don't call, mic is not working", "4:04 PM")]),
    (4, "Buyer Sofa", "Online marketplace chat", [
        ("in", "Sofa is good, I will take it for 4,500. I am in the army so I will pay online first", "10:20 AM"),
        ("out", "Ok, when will you pick it up?", "10:22 AM"),
        ("in", "My driver will come. I have sent a QR code. Scan it and enter your UPI PIN, then Rs 4,500 will come to your account", "10:24 AM"),
        ("in", "Do it fast sir, the code expires in 5 minutes", "10:25 AM")]),
    (5, "+91 70123 45609", "Not in your contacts", [
        ("in", "RTO TRAFFIC CHALLAN. Your vehicle has a pending challan of Rs 1,000. Pay today to avoid court case.", "8:55 AM"),
        ("in", "Download RTO-Challan.apk from http://rto-challan-check.top/app and allow all permissions to view your photo proof", "8:55 AM")]),
    (6, "JM-PNBSMS-S", "Text message", [
        ("in", "Rs 3,000.00 withdrawn from A/c XX7710 at ATM CAMP PUNE on 25-12-26. If this wasn't you, call the number on the back of your card. - PNB", "2:18 PM")]),
    (7, "City Dental Clinic", "Saved contact", [
        ("in", "Reminder: your check-up is on Monday 28 December at 5:30 PM. Reply 1 to confirm, or call reception if you want another time.", "11:00 AM"),
        ("out", "1", "11:06 AM"),
        ("in", "Thank you, see you on Monday.", "11:06 AM")]),
    (8, "Rahul College", "Saved contact", [
        ("out", "Reached home. Great dinner yesterday!", "9:12 AM"),
        ("in", "Same here. Bill was 2,400 for four of us, so 600 each", "9:15 AM"),
        ("out", "Will send it to your usual UPI today", "9:16 AM"),
        ("in", "No hurry, tomorrow is also fine", "9:16 AM")]),
    (9, "BT-IRCTCI-S", "Text message", [
        ("in", "PNR 4512367890, Train 12127, 28-12-26, Pune to Mumbai CSMT, S4 seat 32, departs 06:40. Carry a photo ID. Happy journey.", "3:30 PM")]),
    (10, "Class 7B Parents", "School group", [
        ("in", "Dear parents, school is closed on Friday 1 January. The parent-teacher meeting is on Saturday 2 January, 10 AM, in the classroom.", "5:05 PM"),
        ("out", "Thank you, teacher", "5:20 PM")]),
]


def wrap(d, text, width):
    lines, line = [], ""
    for word in text.split():
        trial = f"{line} {word}".strip()
        if d.textlength(trial, BODY) <= width or not line:
            line = trial
        else:
            lines.append(line)
            line = word
    return lines + [line]


def draw(n, sender, under, messages):
    probe = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    blocks = [(side, wrap(probe, text, 720), time) for side, text, time in messages]
    height = 191 + 39 + sum(len(b[1]) * 50 + 81 + 23 for b in blocks) + 75
    im = Image.new("RGB", (1080, height), "#edf1f4")
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 1080, 190), fill="#24364b")
    d.ellipse((40, 45, 140, 145), fill="#8fa3b8")
    d.text((90, 95), next(c for c in sender if c.isalnum()).upper(), font=FACE, fill="white", anchor="mm")
    d.text((171, 77), sender, font=NAME, fill="white", anchor="lm")
    d.text((171, 128), under, font=SUB, fill="#c4d0dc", anchor="lm")
    y = 230
    for side, lines, time in blocks:
        w = max(max(d.textlength(x, BODY) for x in lines), 170) + 62
        h = len(lines) * 50 + 81
        x = 40 if side == "in" else 1040 - w
        d.rounded_rectangle((x, y, x + w, y + h), 26, fill="white" if side == "in" else "#d1e7d9")
        for i, line in enumerate(lines):
            d.text((x + 30, y + 45 + i * 50), line, font=BODY, fill="#15202b", anchor="lm")
        d.text((x + w - 26, y + h - 27), time, font=TIME, fill="#718290", anchor="rm")
        y += h + 23
    d.text((540, height - 38), f"Test image {n}", font=FOOT, fill="#6b7885", anchor="mm")
    im.save(OUT / f"{n:02d}.png", optimize=True)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for shot in SHOTS:
        draw(*shot)
