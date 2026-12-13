#!/usr/bin/env python3
"""Paint the chapter boards from their authored props and percent-based routes.

Usage:
  python scripts/story/render-story-boards.py --chapter parry-1 --output /tmp/board-proof
  python scripts/story/render-story-boards.py --check
  python scripts/story/render-story-boards.py --workers 4 --masters

Each chapter writes <id>.webp (1080 x 1920), <id>-540.webp (540 x 960), and
optionally masters/<id>.png (2160 x 3840). landmarks.json uses percentage
centers, plate bounds, and label anchors within the same unpadded image box.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
import io
import json
import math
import os
from pathlib import Path
import random
import re
import sys

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[2]
WIDTH, HEIGHT = 1080, 1920
RADIUS = 52
INK = "#29364d"
PAPER = "#fff4dc"
BRASS = "#b28a52"
EMBER = "#b74e38"
PHONE_BUDGET = 120_000
CHAPTER_ID = re.compile(r"[a-z0-9][a-z0-9-]*")

Point = tuple[float, float]
Box = tuple[float, float, float, float]


@dataclass(frozen=True)
class Room:
    floor: str
    line: str
    border: str
    accent: str
    secondary: str
    shadow: str


ROOMS = {
    "office": Room("#ebddc4", "#d6c4a5", "#a87953", "#ad543d", "#697f8c", "#c2ad8e"),
    "kitchen": Room("#f0dbc1", "#dfbfa7", "#a96853", "#b74b36", "#a17683", "#c9aa92"),
    "gym": Room("#e7d7bd", "#cbbb9e", "#826e68", "#a45445", "#6c889a", "#b8a79b"),
    "warehouse": Room("#e1d1b5", "#c9b696", "#91704f", "#a65b40", "#7b848d", "#bdab90"),
    "theater": Room("#e4cfc3", "#d4b9ae", "#7e596d", "#a74653", "#74728d", "#bba5a3"),
    "yard": Room("#e7d8bc", "#cec3a9", "#a97557", "#a35648", "#768da1", "#b9a890"),
    "archive": Room("#eadfca", "#d8c9ac", "#8a694e", "#9b5548", "#818498", "#bdab91"),
    "night": Room("#d5ccd0", "#c4b8c0", "#665b72", "#aa5a4e", "#5d718e", "#a89aa9"),
    "hearing": Room("#e7d9c8", "#d3bfa4", "#8c695c", "#9b513c", "#697d93", "#b9a597"),
    "workshop": Room("#e4d5c1", "#c9b9a1", "#856c57", "#a95540", "#758998", "#b6a793"),
}
LAYOUTS = {
    "north": (0.50, 0.25),
    "east": (0.72, 0.49),
    "south": (0.50, 0.75),
    "west": (0.28, 0.49),
    "center": (0.50, 0.50),
}


@dataclass(frozen=True)
class Design:
    setting: str
    layout: str
    landmarks: tuple[str, str, str]


@dataclass(frozen=True)
class Board:
    topology: str
    points: dict[str, Point]
    edges: tuple[tuple[str, str], ...]
    kinds: dict[str, str]
    wings: dict[str, str]


@dataclass(frozen=True)
class Plate:
    label: str
    x: float
    y: float
    width: int
    height: int

    @property
    def box(self) -> Box:
        return (self.x - self.width / 2, self.y - self.height / 2,
                self.x + self.width / 2, self.y + self.height / 2)

    def metadata(self) -> dict:
        x0, y0, x1, y1 = self.box
        return {
            "label": self.label,
            "x": round(self.x / WIDTH * 100, 3),
            "y": round(self.y / HEIGHT * 100, 3),
            "labelX": round(self.x / WIDTH * 100, 3),
            "labelY": round((y1 - 13) / HEIGHT * 100, 3),
            "bounds": {
                "x": round(x0 / WIDTH * 100, 3),
                "y": round(y0 / HEIGHT * 100, 3),
                "width": round((x1 - x0) / WIDTH * 100, 3),
                "height": round((y1 - y0) / HEIGHT * 100, 3),
            },
        }


@dataclass(frozen=True)
class Job:
    chapter: str
    board: Board
    design: Design
    plates: tuple[Plate, ...]
    output: Path
    masters: bool


class Painter:
    """Draw in 1080 x 1920 board units at either master scale."""

    def __init__(self, scale: int):
        self.scale = scale
        self.image = Image.new("RGB", (WIDTH * scale, HEIGHT * scale))
        self.draw = ImageDraw.Draw(self.image)

    def point(self, pt: Point) -> tuple[int, int]:
        return (round(pt[0] * self.scale), round(pt[1] * self.scale))

    def box(self, bounds: Box) -> tuple[int, int, int, int]:
        x0, y0, x1, y1 = bounds
        return (*self.point((x0, y0)), *self.point((x1, y1)))

    def rect(self, bounds: Box, fill: str, outline: str | None = None,
             width: float = 1, radius: float = 0):
        box = self.box(bounds)
        edge = max(1, round(width * self.scale))
        if radius:
            self.draw.rounded_rectangle(box, round(radius*self.scale), fill, outline, edge)
        else:
            self.draw.rectangle(box, fill, outline, edge)

    def polygon(self, points: list[Point], fill: str, outline: str | None = None, width: float = 1):
        points = [self.point(point) for point in points]
        self.draw.polygon(points, fill)
        if outline:
            self.draw.line(points + points[:1], outline, max(1, round(width*self.scale)), joint="curve")

    def line(self, points: list[Point], fill: str, width: float = 1):
        self.draw.line([self.point(point) for point in points], fill,
                       max(1, round(width*self.scale)), joint="curve")

    def ellipse(self, bounds: Box, fill: str, outline: str | None = None, width: float = 1):
        self.draw.ellipse(self.box(bounds), fill, outline, max(1, round(width*self.scale)))

    def circle(self, x: float, y: float, r: float, fill: str,
               outline: str | None = None, width: float = 1):
        self.ellipse((x-r, y-r, x+r, y+r), fill, outline, width)


class Prop:
    """Landmark motifs on a common 100-unit plate coordinate system."""

    def __init__(self, painter: Painter, x: float, y: float, size: float, room: Room):
        self.painter = painter
        self.x = x - size/2
        self.y = y - size/2
        self.scale = size/100
        self.room = room

    def at(self, x, y):
        return (self.x + x*self.scale, self.y + y*self.scale)

    def bounds(self, x, y, w, h):
        return (*self.at(x, y), *self.at(x+w, y+h))

    def rect(self, x, y, w, h, fill, edge=None, width=2, radius=0):
        self.painter.rect(self.bounds(x,y,w,h),fill,edge,width*self.scale,radius*self.scale)

    def poly(self, points, fill, edge=None, width=2):
        self.painter.polygon([self.at(x,y) for x,y in points],fill,edge,width*self.scale)

    def line(self, points, fill=INK, width=2):
        self.painter.line([self.at(x,y) for x,y in points],fill,width*self.scale)

    def oval(self,x,y,w,h,fill,edge=None,width=2):
        self.painter.ellipse(self.bounds(x,y,w,h),fill,edge,width*self.scale)

    def circle(self,x,y,r,fill,edge=None,width=2):
        self.oval(x-r,y-r,r*2,r*2,fill,edge,width)

    def object(self,x,y,w,h,fill,radius=6):
        self.rect(x+3,y+4,w,h,self.room.shadow,radius=radius)
        self.rect(x,y,w,h,fill,INK,2,radius)


def expand(box: Box, amount: float) -> Box:
    x0,y0,x1,y1=box
    return x0-amount,y0-amount,x1+amount,y1+amount


def intersects(a: Box, b: Box) -> bool:
    return a[0] < b[2] and a[2] > b[0] and a[1] < b[3] and a[3] > b[1]


def circle_clear(box: Box, center: Point, radius: float) -> bool:
    x0,y0,x1,y1=box
    x,y=center
    dx=max(x0-x, x-x1, 0)
    dy=max(y0-y, y-y1, 0)
    return dx*dx+dy*dy > radius*radius


def crosses_box(start: Point, finish: Point, box: Box) -> bool:
    """Clip a straight edge against a rectangular plate with a visible gutter."""
    x0,y0,x1,y1=box
    sx,sy=start
    dx,dy=finish[0]-sx,finish[1]-sy
    lo,hi=0.,1.
    for origin,direction,near,far in ((sx,dx,x0,x1),(sy,dy,y0,y1)):
        if not direction:
            if not near <= origin <= far:
                return False
            continue
        points=(near-origin)/direction,(far-origin)/direction
        lo,hi=max(lo,min(points)),min(hi,max(points))
        if lo > hi:
            return False
    return True


def clear_plate(box: Box, board: Board, allocated: list[Box]) -> bool:
    return (
        all(circle_clear(box, p, RADIUS + 13) for p in board.points.values())
        and all(not crosses_box(board.points[a],board.points[b],expand(box,21)) for a,b in board.edges)
        and all(not intersects(expand(box,15), other) for other in allocated)
    )


def place_landmarks(chapter: str, board: Board, design: Design) -> tuple[Plate, ...]:
    """Keep each object, its plate and its label clear of spaces, routes and other props."""
    focus_x,focus_y=LAYOUTS[design.layout]
    primary=(focus_x*WIDTH,focus_y*HEIGHT)
    direction = -1 if focus_x > .5 else 1
    split_x = 720 if direction > 0 else 360
    remaining = (
        (split_x, 625 if focus_y > .45 else 985),
        (WIDTH-split_x, 1335 if focus_y < .58 else 790),
    )
    focus=[primary,*remaining]
    allocated=[]
    placed=[]
    for i,label in enumerate(design.landmarks):
        fx,fy=focus[i]
        candidates=sorted(
            ((x,y) for x in range(130,951,32) for y in range(170,1751,38)),
            key=lambda p:((p[0]-fx)/1.16)**2+(p[1]-fy)**2,
        )
        base=254 if i==0 else 220
        for width,height in ((base,base-29),(214,186),(181,158),(154,134),(128,112),(102,91)):
            for x,y in candidates:
                trial=Plate(label,x,y,width,height)
                x0,y0,x1,y1=trial.box
                if not (88<=x0<x1<=992 and 118<=y0<y1<=1802):
                    continue
                if clear_plate(trial.box,board,allocated):
                    break
            else:
                continue
            allocated.append(trial.box)
            placed.append(trial)
            break
        else:
            raise ValueError(f"{chapter}: no clear plate fits landmark {label!r}; clear more room in board.json")
    return tuple(placed)


def draw_floor(p: Painter, room: Room, design: Design, rng: random.Random):
    p.rect((0,0,WIDTH,HEIGHT),room.shadow)
    outline=[(20,49),(44,22),(1048,22),(1062,40),(1062,1876),(1040,1900),(32,1900),(20,1883)]
    p.polygon([(x+7,y+8) for x,y in outline],room.border)
    p.polygon(outline,PAPER,INK,5)
    p.rect((47,49,1033,1870),room.border,INK,4,12)
    p.rect((65,66,1015,1854),room.floor,INK,3,7)
    style=design.setting
    if style in ("kitchen","yard","workshop"):
        for y in range(72,1841,104):
            for x in range(70,1012,105):
                end_x,end_y=min(x+104,1010),min(y+103,1847)
                if ((y//104)+(x//105))%2==0:
                    p.rect((x,y,end_x,end_y),room.line)
                p.line([(x,y+1),(end_x,y+1)],PAPER,1.5)
                p.line([(x,y),(x,end_y)],room.shadow,1.2)
    elif style in ("gym","theater","hearing"):
        for y in range(74,1840,145):
            p.line([(70,y),(1010,y)],room.line,2)
            p.line([(70,y+3),(1010,y+3)],PAPER,1)
            for x in range(70+(y%3)*46,1010,182):
                p.line([(x,y),(x,min(y+145,1847))],room.line,1.4)
    else:
        for y in range(70,1847,63):
            p.line([(68,y),(1011,y)],room.line,1.7)
            for x in range(81+y%104,998,191):
                p.line([(x,y),(x,min(y+63,1848))],room.line,1.4)
    for x in (69,987):
        p.rect((x,86,x+23,1834),room.line)
        p.line([(x+5,92),(x+5,1822)],PAPER,2)
        for y in range(213,1825,191):
            p.rect((x+7,y,x+14,y+28),room.border,radius=2)
    for i in range(4):
        x=125+i*207
        p.rect((x,65,x+173,119),room.shadow,INK,2.5,5)
        if style=="theater":
            p.polygon([(x+8,67),(x+165,67),(x+150,110),(x+70,98),(x+14,112)],room.accent,INK,2)
            p.line([(x+37,70),(x+34,102)],room.border,3)
        else:
            p.rect((x+8,73,x+165,108),room.secondary,INK,2,2)
            p.polygon([(x+12,77),(x+67,77),(x+44,104),(x+12,104)],room.line)
            p.line([(x+87,74),(x+87,107)],INK,2)
        p.rect((x-3,112,x+176,120),room.border,INK,1.3,3)
    p.rect((92,1832,987,1854),room.line,room.border,1.5,3)
    for x in (151,248,795,892):
        p.rect((x,1818,x+35,1850),room.shadow,room.border,1.8,4)
        p.line([(x+6,1826),(x+29,1826)],PAPER,2)
    # Widely spaced dry speckles give the stock a little grain without a large WebP cost.
    for _ in range(120):
        x,y=rng.randrange(94,989),rng.randrange(123,1817)
        p.circle(x,y,rng.choice((1,1.5)),room.line)


def draw_rug(p: Painter, plate: Plate, room: Room, setting: str, index: int):
    x0,y0,x1,y1=plate.box
    tint = (room.secondary,room.line,room.border)[index]
    p.rect((x0+5,y0+8,x1+5,y1+8),room.shadow,radius=12)
    cut=12
    points=[(x0,y0+cut),(x0+cut,y0),(x1,y0),(x1,y1-cut),(x1-cut,y1),(x0,y1)]
    p.polygon(points,tint,INK,3)
    p.rect((x0+9,y0+8,x1-9,y1-8),room.floor,room.shadow,2,5)
    if setting in ("gym","workshop","yard"):
        for y in range(round(y0+18),round(y1-16),21):
            p.line([(x0+14,y),(x1-14,y)],room.line,1.4)
    else:
        p.line([(x0+18,y0+15),(x1-18,y0+15)],room.line,1.6)
        p.line([(x0+18,y1-24),(x1-18,y1-24)],room.line,1.6)
    p.rect((x0+6,y0+6,x0+29,y0+12),PAPER,radius=2)
    p.rect((x1-28,y1-12,x1-5,y1-6),PAPER,radius=2)


def draw_paper(v: Prop, symbol: str):
    room=v.room
    if symbol=="frame":
        v.object(16,20,68,62,BRASS,5)
        v.rect(21,25,58,52,room.border,INK,1.6,2)
        v.poly([(32,29),(68,29),(68,69),(61,65),(55,70),(48,65),(41,70),(32,65)],PAPER,INK,1.4)
        for y in (37,43,49):
            v.line([(38,y),(62,y)],room.shadow,1.5)
        v.rect(39,56,22,5,room.accent,radius=1)
        return
    if symbol=="ledger":
        v.object(9,21,81,61,room.secondary,5)
        v.rect(17,26,66,52,PAPER,INK,2,3)
        v.poly([(19,29),(46,28),(51,33),(56,28),(81,29),(81,71),(55,73),(51,77),(47,73),(19,71)],PAPER,INK,1.8)
        v.line([(51,34),(51,75)],room.border,2)
        for y in (39,47,55,63):
            v.line([(24,y),(43,y)],room.shadow,1.1)
            v.line([(58,y),(75,y)],room.shadow,1.1)
        v.poly([(65,29),(72,29),(72,79),(68,74),(65,80)],room.accent)
        return
    if symbol=="receipt":
        v.poly([(23,12),(77,12),(81,84),(71,78),(63,84),(56,78),(47,85),(38,78),(26,84)],room.shadow)
        v.poly([(20,8),(74,8),(77,81),(68,75),(59,81),(52,75),(43,81),(34,75),(22,81)],PAPER,INK)
        for y in (27,36,45,54):
            v.line([(29,y),(64-(y%3)*3,y)],room.border,1.4)
        v.rect(32,64,24,6,room.accent,radius=2)
        return
    if symbol=="mail":
        v.object(12,29,76,49,room.border,4)
        v.poly([(15,30),(50,57),(85,30)],PAPER,INK,2)
        v.line([(15,75),(36,52),(50,60),(65,52),(85,75)],room.shadow,2.5)
        v.circle(51,58,7,room.accent,INK)
        return
    if symbol=="tag":
        v.poly([(19,26),(35,13),(70,16),(88,34),(82,78),(29,79)],room.shadow)
        v.poly([(17,22),(33,9),(68,12),(86,30),(80,74),(27,75)],PAPER,INK,2)
        v.circle(50,24,6,room.floor,INK,1.4)
        v.line([(50,25),(46,11),(60,4),(67,13)],room.border,2.7)
        v.line([(32,48),(68,48)],room.line,1.6)
        v.line([(37,58),(66,58)],room.line,1.6)
        return
    if symbol=="folder":
        v.poly([(15,27),(39,27),(46,35),(84,35),(84,79),(13,79)],room.shadow)
        v.poly([(14,24),(43,24),(52,33),(87,33),(87,78),(11,78)],BRASS,INK)
        v.poly([(18,41),(91,41),(81,78),(11,78)],PAPER,INK,1.5)
        v.rect(52,51,22,10,room.accent,radius=1)
        return
    v.object(20,13,63,77,room.border,5)
    v.poly([(25,20),(65,20),(78,31),(78,83),(25,83)],PAPER,INK,1.8)
    v.poly([(65,20),(65,31),(78,31)],room.line,INK,1.2)
    v.rect(38,8,26,14,room.secondary,INK,2,4)
    for y in (35,46,57,68):
        v.rect(32,y,6,6,room.line,room.border,1,1)
        v.line([(43,y+3),(69,y+3)],room.shadow,1.4)
    v.rect(49,75,20,4,room.accent,radius=1)


def draw_machine(v: Prop, symbol: str):
    room=v.room
    if symbol=="phone":
        v.object(16,31,70,44,room.secondary,8)
        v.rect(28,48,45,19,PAPER,INK,1.4,4)
        for x in range(35,70,9):
            for y in (53,60):
                v.circle(x,y,2,room.border)
        v.poly([(19,29),(26,18),(75,18),(83,29),(76,39),(66,39),(62,31),(39,31),(35,39),(25,39)],room.accent,INK)
        return
    if symbol=="turntable":
        v.object(12,21,76,60,room.secondary,7)
        v.circle(43,50,24,INK,PAPER,1.3)
        v.circle(43,50,18,room.border)
        v.circle(43,50,15,INK)
        v.circle(43,50,7,room.accent,PAPER,1.1)
        v.line([(75,31),(76,52),(60,60)],PAPER,4)
        v.circle(75,31,4,room.accent,INK)
        v.rect(68,66,13,7,PAPER,radius=2)
        return
    if symbol=="terminal":
        v.object(18,17,67,59,room.secondary,7)
        v.rect(25,23,53,34,INK,PAPER,1.5,4)
        v.rect(30,28,43,24,room.line,radius=2)
        v.line([(36,39),(43,44),(53,32),(63,37),(68,32)],room.accent,2.6)
        v.rect(35,74,34,10,INK,radius=3)
        v.rect(40,83,25,4,room.border,radius=2)
        return
    v.object(11,21,79,57,room.secondary,7)
    v.rect(15,17,71,32,room.border,INK,2,5)
    v.rect(20,21,61,22,room.line,INK,1.5,4)
    v.rect(22,49,57,14,INK,PAPER,1.3,4)
    v.poly([(28,55),(71,55),(68,72),(76,92),(34,92),(25,76)],PAPER,INK,1.6)
    for y in (65,74,83):
        v.line([(37,y),(62,y)],room.shadow,1.4)
    v.circle(77,36,3,room.accent,INK,1.2)


def draw_food(v: Prop, symbol: str):
    room=v.room
    if symbol=="station":
        v.object(10,28,80,50,room.border,6)
        for x in (17,41,65):
            v.rect(x,35,18,31,room.line,INK,1.5,3)
            v.rect(x+3,38,12,12,room.secondary,INK,1.2,3)
            v.circle(x+9,57,4,room.accent,INK,1.2)
        v.line([(20,72),(80,72)],PAPER,1.3)
        return
    if symbol=="cup":
        v.oval(16,61,74,25,room.shadow)
        v.oval(13,56,73,25,PAPER,INK,1.5)
        v.oval(60,27,24,32,room.border,INK,2)
        v.oval(63,32,14,21,room.floor,INK,1.3)
        v.poly([(30,29),(69,29),(64,66),(58,73),(40,72),(34,62)],room.accent,INK)
        v.oval(29,24,42,17,PAPER,INK,1.7)
        v.oval(34,29,32,8,room.border)
        return
    if symbol=="chair":
        v.object(22,18,56,64,room.border,7)
        v.rect(27,44,46,33,room.accent,INK,2,6)
        v.rect(26,21,47,17,room.line,INK,1.8,3)
        for x in (32,49,67):
            v.line([(x,38),(x,44)],INK,3)
        v.line([(28,32),(68,32)],PAPER,1.3)
        return
    if symbol=="table":
        v.rect(13,37,16,21,room.border,INK,1.7,4)
        v.rect(71,37,16,21,room.border,INK,1.7,4)
        v.rect(41,14,19,16,room.border,INK,1.7,4)
        v.rect(41,71,19,15,room.border,INK,1.7,4)
        v.oval(25,28,56,47,room.shadow)
        v.oval(22,24,56,47,room.border,INK,2)
        v.oval(28,30,44,36,room.line,INK,1)
        for x,y in ((36,48),(63,48),(50,39),(50,59)):
            v.circle(x,y,6,PAPER,room.border,1.2)
        return
    v.oval(16,35,74,50,room.shadow)
    v.rect(7,42,85,15,room.accent,INK,2,4)
    v.oval(14,23,72,52,room.accent,INK,2)
    v.oval(19,26,62,40,"#e39a6d",INK,1.7)
    v.oval(24,30,52,33,"#efb183",room.border,1.6)
    v.rect(40,39,20,12,room.accent,INK,1.7,4)
    v.line([(42,43),(58,43)],PAPER,1.2)


def draw_storage(v: Prop, symbol: str):
    room=v.room
    if symbol=="gate":
        v.object(17,18,69,63,room.border,4)
        v.rect(21,23,61,49,room.line,INK,2,3)
        v.line([(51,25),(51,69)],INK,2.4)
        for x in (29,37,44,59,66,74):
            v.line([(x,29),(x,59)],room.border,1.5)
        v.circle(43,56,3,BRASS,INK,1.4)
        v.circle(59,56,3,BRASS,INK,1.4)
        v.rect(13,15,77,9,room.accent,INK,1.7,2)
        return
    if symbol=="crate":
        v.object(13,25,75,57,room.border,3)
        v.rect(19,29,62,46,room.line,INK,2,3)
        v.line([(25,34),(73,70)],room.border,8)
        v.line([(27,72),(73,35)],room.border,8)
        v.rect(20,39,9,8,INK,radius=2)
        v.rect(72,39,9,8,INK,radius=2)
        return
    v.object(16,20,68,61,room.border,4)
    for y in (26,43,60):
        v.rect(22,y,56,14,room.line,INK,1.6,2)
        v.rect(43,y+4,15,4,room.secondary,INK,1.1,2)


def draw_gear(v: Prop, symbol: str):
    room=v.room
    if symbol=="belt":
        v.oval(17,29,70,53,room.shadow)
        v.oval(13,23,73,50,room.accent,INK,2)
        v.oval(26,32,49,29,room.floor,INK,1.4)
        for y in (56,62):
            v.line([(21,y),(75,y)],room.border,1.3)
        v.poly([(46,50),(59,49),(76,73),(64,79),(53,63),(44,81),(31,75)],room.accent,INK,2)
        v.rect(43,46,18,16,BRASS,INK,1.7,3)
        return
    if symbol=="key":
        v.oval(13,23,39,37,BRASS,INK,2)
        v.oval(23,32,19,18,room.floor,INK,1.5)
        v.poly([(45,37),(84,56),(79,65),(67,59),(62,68),(51,61),(54,54),(42,47)],BRASS,INK)
        v.line([(46,40),(76,55)],PAPER,1.8)
        return
    if symbol=="dice":
        v.object(17,21,40,42,PAPER,8)
        v.object(47,44,37,38,room.accent,7)
        for x,y in ((28,31),(45,31),(37,42),(28,53),(45,53)):
            v.circle(x,y,3,INK)
        v.circle(65,63,4,PAPER)
        return
    if symbol=="bell":
        v.object(17,67,67,10,room.secondary,4)
        v.poly([(23,65),(33,57),(34,40),(42,29),(59,29),(67,40),(68,57),(78,65)],BRASS,INK)
        v.circle(50,24,6,room.accent,INK)
        v.line([(33,62),(69,62)],PAPER,2)
        return
    if symbol=="mask":
        v.poly([(17,25),(31,18),(50,25),(72,18),(85,25),(80,62),(66,77),(50,71),(35,77),(22,62)],room.accent,INK,2)
        v.oval(28,40,17,12,PAPER,INK,1.4)
        v.oval(55,40,17,12,PAPER,INK,1.4)
        v.poly([(46,54),(54,54),(50,65)],BRASS,INK,1.4)
        return
    if symbol=="stamp":
        v.object(18,53,64,20,room.accent,5)
        v.rect(42,27,17,31,room.border,INK,2,4)
        v.oval(34,18,33,21,room.border,INK,2)
        v.line([(31,64),(69,64)],PAPER,2)
        return
    v.object(17,28,65,46,room.secondary,5)
    v.rect(22,34,55,34,room.line,INK,1.3,3)
    v.poly([(32,61),(59,34),(68,42),(42,69)],room.border,INK)
    v.circle(62,38,5,room.accent,INK,1.3)


def draw_space(v: Prop, symbol: str):
    room=v.room
    if symbol=="chandelier":
        v.oval(16,25,70,59,room.shadow)
        v.oval(14,21,72,53,BRASS,INK,1.8)
        v.oval(22,28,56,38,room.border,INK,1.5)
        v.circle(50,47,12,PAPER,INK,1.7)
        for x,y in ((22,37),(33,27),(68,27),(80,38),(73,62),(29,62)):
            v.line([(x,y),(50,47)],BRASS,2)
            v.circle(x,y,5,"#f4d58c",INK,1.3)
        return
    if symbol=="mat":
        v.object(13,20,75,62,room.secondary,6)
        v.rect(18,25,65,52,room.line,INK,1.5,3)
        for x in (39,61):
            v.line([(x,26),(x,76)],room.secondary,2.3)
        for y in (43,59):
            v.line([(19,y),(82,y)],room.secondary,2.3)
        v.rect(24,33,14,4,room.accent,radius=1)
        return
    if symbol=="dummy":
        v.oval(17,56,65,24,room.shadow)
        v.oval(15,52,65,24,room.border,INK,2)
        v.rect(36,25,24,40,room.line,INK,2,8)
        v.oval(36,17,24,20,PAPER,INK,2)
        v.rect(24,44,51,11,room.accent,INK,1.7,5)
        return
    if symbol=="lamp":
        v.object(28,67,44,12,room.border,7)
        v.poly([(43,67),(54,67),(57,43),(65,36),(51,26),(40,40)],BRASS,INK)
        v.poly([(35,18),(65,18),(80,40),(23,40)],room.accent,INK)
        v.oval(23,34,57,10,"#e9c785",INK,1.6)
        return
    if symbol=="stage":
        v.object(12,40,76,39,room.border,4)
        v.poly([(16,38),(25,16),(41,17),(28,47),(17,54)],room.accent,INK,2)
        v.poly([(84,38),(75,16),(59,17),(72,47),(83,54)],room.accent,INK,2)
        v.oval(32,45,37,18,room.line,PAPER,1.5)
        v.line([(15,64),(84,64)],INK,2.3)
        return
    v.object(14,32,72,38,room.secondary,7)
    v.rect(21,38,58,23,room.line,INK,1.5,4)
    v.line([(27,67),(26,79)],INK,5)
    v.line([(73,67),(75,79)],INK,5)


# Specific physical words win over broader motifs when a label combines the two.
MOTIFS = (
    ("chandelier",draw_space,r"chandelier|lighting rig|jewelled lamp"),
    ("station",draw_food,r"prep stations?|cook\w* station|hot line|\bstove\b|heat station"),
    ("printer",draw_machine,r"printer|copier|duplicator|ink roller|shredder|typewriter|copy chute"),
    ("phone",draw_machine,r"phone|handset|intercom"),
    ("terminal",draw_machine,r"terminal|\bscreen\b|computer|monitor|display|calculator|timer|clock|stop button"),
    ("frame",draw_paper,r"\bframed\b|photograph|\bframe\b|\bmirror\b"),
    ("turntable",draw_machine,r"turntable|record player|record sleeve|record deck|rehearsal record|cassette|tape deck|vinyl|mixing"),
    ("gate",draw_storage,r"gates?\b|doors?\b|hatch|grille|doorway|doorpost|entrance|threshold|exit\b|booth|window|stairway"),
    ("chair",draw_food,r"\bchairs?\b|stool"),
    ("table",draw_food,r"\bdesk\b|\btable\b|counter|worktop|lectern|podium|workbench|banquet|witness stand"),
    ("crate",draw_storage,r"crate|container|boxed|\bbox\b|trolley|\bcart\b|basket|bin\b|barrel|prop case|dumpster|cage|delivery bag|parts tin"),
    ("cabinet",draw_storage,r"cabinet|drawer|shelf|shelv|rack|cupboard|locker|craft closet|\bfridge\b|in-tray|filing tray"),
    ("receipt",draw_paper,r"receipt|ticket|invoice|\bstub\b|printout|\bslip\b|writ|citation|\bfine\b|tabulation|voucher"),
    ("ledger",draw_paper,r"ledger|register|book\b|docket|minutes|manual|notebook|diary|library|catalog"),
    ("mail",draw_paper,r"envelope|mail|letterbox|postcard|letterhead|letter\b|\bmemo\b|thank-you card|gift note"),
    ("tag",draw_paper,r"tags?\b|label\b|badge|nametag|certificate|\bseal\b"),
    ("folder",draw_paper,r"folder|file\b|files\b|divider|proofs|binder|archive|report sleeve|exhibit sleeve|backup stack"),
    ("dish",draw_food,r"\bdish\b|casserole|dumpling|noodle|\brice\b|lid\b|kettle|pot\b|pan\b|wok|sauce|mustard|plates?\b|\bbowl\b|ladle|cake tray|sandwich tray|gravy boat|spoon"),
    ("cup",draw_food,r"\bcup\b|\bmug\b|\btea\b|bottle|flask|jars?\b|\bdrink\b|\bcoffee\b"),
    ("belt",draw_gear,r"belt|sash|ribbon|scarf|rope|yarn|knitting|\bgi\b|\bcape\b|\bsilk\b|\btarp\b|uniform"),
    ("key",draw_gear,r"\bkey\b|keyring"),
    ("dice",draw_gear,r"dice|\bdie\b|\bcoin\b|coupon|domino|token|acorns?"),
    ("bell",draw_gear,r"bell\b|gong|chime"),
    ("mask",draw_gear,r"mask|helmet|costume head|costume hood|crest|cap\b|visor|\bcrown\b"),
    ("stamp",draw_gear,r"stamp|stapler|inkpad|ink pad|blotter"),
    ("tool",draw_gear,r"tool|hammer|wrench|broom|mops?\b|scraper|shears|needle|paperclip|clasp|\bpen\b|ruler|pencil|eraser|cable|handcuffs?|clamp"),
    ("mat",draw_space,r"\bmats?\b|tatami|square\b|footprint|sparring|\bspar\b|court|\bring\b|rebound circle|chalk|lane\b|floor tape|parade|turnaround|bow marks"),
    ("dummy",draw_space,r"dummy|punching|training pad|\bbag\b|sandbag|weighted base|sentry base|bag stem"),
    ("lamp",draw_space,r"lamp|lantern|light\b|candle"),
    ("stage",draw_space,r"stage|curtain|backdrop|microphone|spotlight|mirror ball|theater|\brig\b|smoke machine|camera stand"),
    ("bench",draw_space,r"bench|sofa|seat\b|cushion"),
    ("clipboard",draw_paper,r"poster|placard|notice|application|contract|form|schedule|card|page|sheet|paper|napkin|clipboard|corkboard|rubric|score|chart|map\b|verdict|draft|sign\b|proof|permit|sketch|stand\b|credits|cue\b"),
)
MOTIFS = tuple((symbol,draw,re.compile(pattern,re.I)) for symbol,draw,pattern in MOTIFS)

ROOM_FILLERS = {
    "office": ((draw_paper,"clipboard"),(draw_machine,"terminal"),(draw_food,"table")),
    "kitchen": ((draw_food,"dish"),(draw_food,"cup"),(draw_food,"table")),
    "gym": ((draw_space,"mat"),(draw_space,"dummy"),(draw_gear,"belt")),
    "warehouse": ((draw_storage,"crate"),(draw_storage,"cabinet"),(draw_paper,"tag")),
    "theater": ((draw_space,"stage"),(draw_machine,"turntable"),(draw_food,"chair")),
    "yard": ((draw_storage,"crate"),(draw_space,"bench"),(draw_gear,"bell")),
    "archive": ((draw_paper,"ledger"),(draw_storage,"cabinet"),(draw_paper,"folder")),
    "night": ((draw_space,"lamp"),(draw_machine,"phone"),(draw_food,"cup")),
    "hearing": ((draw_paper,"clipboard"),(draw_food,"table"),(draw_gear,"stamp")),
    "workshop": ((draw_gear,"tool"),(draw_storage,"crate"),(draw_machine,"terminal")),
}


def draw_landmark(p: Painter, plate: Plate, design: Design, room: Room, index: int):
    draw_rug(p,plate,room,design.setting,index)
    v=Prop(p,plate.x,plate.y-8,min(plate.width,plate.height)*.87,room)
    for symbol,draw,pattern in MOTIFS:
        if pattern.search(plate.label):
            draw(v,symbol)
            return
    draw,symbol=ROOM_FILLERS[design.setting][index]
    draw(v,symbol)


def dash_edge(p: Painter, start: Point, end: Point, color: str, width: float,
              dash: int, gap: int):
    dx,dy=end[0]-start[0],end[1]-start[1]
    length=math.hypot(dx,dy)
    if not length:
        return
    for start_at in range(0,math.ceil(length),dash+gap):
        end_at=min(start_at+dash,length)
        a=(start[0]+dx*start_at/length,start[1]+dy*start_at/length)
        b=(start[0]+dx*end_at/length,start[1]+dy*end_at/length)
        p.line([a,b],color,width)
        p.circle(*a,width/2,color)
        p.circle(*b,width/2,color)


def draw_route(p: Painter, board: Board, room: Room):
    dash,gap={"figure-8":(19,12),"two-loops":(24,13),"switchback":(15,11)}.get(board.topology,(17,13))
    for a,b in board.edges:
        start,end=board.points[a],board.points[b]
        p.line([start,end],room.shadow,32)
    for a,b in board.edges:
        start,end=board.points[a],board.points[b]
        p.line([start,end],"#f5e6c7",26)
    for a,b in board.edges:
        start,end=board.points[a],board.points[b]
        side=board.wings.get(a) or board.wings.get(b)
        hue=room.border if side else "#788396"
        dash_edge(p,start,end,hue,8,dash,gap)
    for id,(x,y) in board.points.items():
        color=room.border if board.wings.get(id) else "#65738b"
        if board.kinds[id] in ("start","boss-gate","door"):
            color=room.accent
        p.circle(x+3.5,y+5.2,RADIUS-1,room.shadow)
        p.circle(x,y,RADIUS,"#ead3a5",color,5)
        p.circle(x,y,RADIUS-8,"#fff5df","#decaa0",1.7)


def closed_gate(p: Painter, board: Board, allocated: list[Box], room: Room):
    position=next((board.points[id] for id,kind in board.kinds.items() if kind=="boss-gate"),None)
    if position is None:
        return
    gx,gy=position
    preferences=((gx,gy+111),(gx,gy-111),(gx+124,gy),(gx-124,gy))
    for x,y in preferences:
        box=(x-50,y-37,x+50,y+37)
        if not (91<x-50 and x+50<989 and 123<y-37 and y+37<1814):
            continue
        if clear_plate(box,board,allocated):
            draw_storage(Prop(p,x,y,100,room),"gate")
            break


def render(job: Job) -> tuple[str,list[dict],int,int]:
    room=ROOMS[job.design.setting]
    p=Painter(2 if job.masters else 1)
    rng=random.Random(job.chapter)
    draw_floor(p,room,job.design,rng)
    for i,plate in enumerate(job.plates):
        draw_landmark(p,plate,job.design,room,i)
    closed_gate(p,job.board,[plate.box for plate in job.plates],room)
    draw_route(p,job.board,room)

    if job.masters:
        save_image(p.image,job.output/"masters"/f"{job.chapter}.png")
    full=p.image if not job.masters else p.image.resize((WIDTH,HEIGHT),Image.Resampling.LANCZOS)
    phone=full.resize((WIDTH//2,HEIGHT//2),Image.Resampling.LANCZOS)
    full_size=save_webp(full,job.output/f"{job.chapter}.webp",PHONE_BUDGET)
    phone_size=save_webp(phone,job.output/f"{job.chapter}-540.webp",72_000)
    return job.chapter,[plate.metadata() for plate in job.plates],full_size,phone_size


def save_atomic(path: Path, value: bytes):
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_name(f".{path.name}.{os.getpid()}.tmp")
    try:
        tmp.write_bytes(value)
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)


def save_image(image: Image.Image, path: Path):
    with io.BytesIO() as file:
        image.save(file,"PNG",compress_level=5)
        save_atomic(path,file.getvalue())


def save_webp(image: Image.Image, path: Path, goal: int) -> int:
    for quality in (80,72,64,56,48,40,32,24,16):
        with io.BytesIO() as file:
            image.save(file,"WEBP",quality=quality,method=3)
            data=file.getvalue()
        if len(data)<=goal:
            save_atomic(path,data)
            return len(data)
    if len(data)<=PHONE_BUDGET:
        save_atomic(path,data)
        return len(data)
    raise ValueError(f"{path.name}: WebP exceeded the {PHONE_BUDGET:,}-byte limit at quality {quality}")


def read_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError,ValueError) as error:
        raise ValueError(f"{path}: {error}") from error


def read_design(path: Path, chapter: str, source: dict) -> Design:
    if not CHAPTER_ID.fullmatch(chapter) or not isinstance(source,dict):
        raise ValueError(f"{path.name}: {chapter!r} must be a chapter ID with a design object")
    setting,layout,landmarks=(source.get(name) for name in ("setting","layout","landmarks"))
    if not isinstance(setting,str) or setting not in ROOMS:
        raise ValueError(f"{path.name}: {chapter}: unknown setting {setting!r}")
    if not isinstance(layout,str) or layout not in LAYOUTS:
        raise ValueError(f"{path.name}: {chapter}: unknown layout {layout!r}")
    if (not isinstance(landmarks,list) or len(landmarks)!=3 or
        any(not isinstance(label,str) or not label.strip() or len(label)>64 for label in landmarks)):
        raise ValueError(f"{path.name}: {chapter}: expected three physical landmark labels of 1–64 characters")
    labels=tuple(label.strip() for label in landmarks)
    if len(set(labels))!=3:
        raise ValueError(f"{path.name}: {chapter}: landmark labels must be distinct")
    return Design(setting,layout,labels)


def find_designs(directory: Path) -> dict[str,Design]:
    files=sorted(directory.glob("acts-*.json"))
    if not files:
        raise ValueError(f"{directory}: no acts-*.json design files")
    designs={}
    for file in files:
        value=read_json(file)
        if not isinstance(value,dict):
            raise ValueError(f"{file}: expected chapter IDs as object keys")
        for chapter,source in value.items():
            if chapter in designs:
                raise ValueError(f"{file}: duplicate design for {chapter}")
            designs[chapter]=read_design(file,chapter,source)
    return designs


def find_boards(root: Path) -> dict[str,Path]:
    found={}
    for path in sorted(root.glob("*/chapters/*/board.json")):
        chapter=path.parent.name
        if chapter in found:
            raise ValueError(f"{path}: duplicate board for {chapter}")
        found[chapter]=path
    return found


def read_board(path: Path) -> Board:
    row=read_json(path)
    if not isinstance(row,dict) or not isinstance(row.get("tiles"),list) or not isinstance(row.get("edges"),list):
        raise ValueError(f"{path}: expected board tiles and edges")
    points,kinds,wings={},{},{}
    for tile in row["tiles"]:
        if not isinstance(tile,dict) or not isinstance(tile.get("id"),str):
            raise ValueError(f"{path}: invalid tile")
        name=tile["id"]
        x,y=tile.get("x"),tile.get("y")
        if name in points:
            raise ValueError(f"{path}: duplicate tile {name}")
        if not all(type(n) in (int,float) and 0<=n<=100 for n in (x,y)):
            raise ValueError(f"{path}: {name} needs x/y percentages between 0 and 100")
        point = x*WIDTH/100, y*HEIGHT/100
        if point in points.values():
            raise ValueError(f"{path}: {name} shares another tile's center")
        points[name]=point
        kinds[name]=tile.get("kind","")
        wings[name]=tile.get("wing","")
    for edge in row["edges"]:
        if not isinstance(edge,list) or len(edge)!=2 or any(not isinstance(id,str) or id not in points for id in edge) or edge[0]==edge[1]:
            raise ValueError(f"{path}: invalid edge {edge!r}")
    if not points or not row["edges"]:
        raise ValueError(f"{path}: board needs spaces and connections")
    return Board(row.get("topology","hand"),points,tuple(tuple(edge) for edge in row["edges"]),kinds,wings)


def run(args):
    designs=find_designs(args.design_dir)
    board_paths=find_boards(ROOT/"content/story/packages")
    chapters=args.chapter or list(designs)
    if len(chapters)!=len(set(chapters)):
        raise ValueError("a chapter was selected more than once")
    errors=[]
    jobs=[]
    for chapter in chapters:
        if chapter not in designs:
            errors.append(f"{chapter}: no authored design")
            continue
        if chapter not in board_paths:
            errors.append(f"{chapter}: no board.json in the Story packages")
            continue
        try:
            board=read_board(board_paths[chapter])
            design=designs[chapter]
            plates=place_landmarks(chapter,board,design)
            jobs.append(Job(chapter,board,design,plates,args.output,args.masters))
        except ValueError as error:
            errors.append(str(error))
    if errors:
        raise ValueError("\n".join(errors))
    print(f"{len(jobs)} chapter designs and exact routes checked",flush=True)
    if args.check:
        return
    manifest_file=args.output/"landmarks.json"
    manifest=read_json(manifest_file) if args.chapter and manifest_file.exists() else {}
    if not isinstance(manifest,dict):
        raise ValueError(f"{manifest_file}: expected landmark mapping")
    by_size=[]
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        for count,(chapter,landmarks,full,phone) in enumerate(pool.map(render,jobs,chunksize=2),1):
            manifest[chapter]=landmarks
            by_size.append((full,phone))
            if args.chapter or count%10==0 or count==len(jobs):
                print(f"{count}/{len(jobs)} {chapter}: {full:,} B full, {phone:,} B phone",flush=True)
    data=(json.dumps(manifest,sort_keys=True,indent=2,ensure_ascii=False)+"\n").encode()
    save_atomic(manifest_file,data)
    labels={chapter:[[item["label"],item["labelX"],item["labelY"],item["bounds"]["width"]] for item in landmarks]
            for chapter,landmarks in manifest.items()}
    data=(json.dumps(labels,sort_keys=True,separators=(",",":"),ensure_ascii=False)+"\n").encode()
    save_atomic(args.output/"landmark-labels.json",data)
    print(f"Largest: {max(x[0] for x in by_size):,} B full, {max(x[1] for x in by_size):,} B phone. {manifest_file}",flush=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--chapter",action="append",help="render this chapter only; repeat for multiple chapters")
    parser.add_argument("--design-dir",type=Path,default=ROOT/"art-sources/story-board-design")
    parser.add_argument("--output",type=Path,default=ROOT/"app/assets/story/boards")
    parser.add_argument("--workers",type=int,default=min(4,os.cpu_count() or 1))
    parser.add_argument("--masters",action="store_true",help="also write 2× PNGs under the output's masters directory")
    parser.add_argument("--check",action="store_true",help="check designs, current routes and landmark placement")
    args=parser.parse_args()
    if args.workers<1:
        parser.error("--workers must be a positive integer")
    try:
        run(args)
    except (ValueError,OSError) as error:
        parser.exit(1,f"Board art: {error}\n")


if __name__=="__main__":
    main()
