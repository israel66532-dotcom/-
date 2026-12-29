"""The six speakers: which Rocketbox head on which body, colours, light, framing."""
from mathutils import Vector
P = {
 'pm': dict(head='business-male-06', body='business-male-02', grey=(.62, .5), hair=dict(n=26000, len=.013, lift=.35), arms=52,
            key=(34, (1, .93, .84)), fill=(9, (.9, .94, 1)), rim=(30, (1, .86, .7)), cam=(.10, .02), lens=88),
 'usa': dict(head='business-male-04', body='business-male-01', arms=52,
            key=(32, (1, .95, .88)), fill=(10, (.86, .93, 1)), rim=(26, (.86, .93, 1)), cam=(-.10, .02), lens=88),
 'spox': dict(head='business-female-04', body='pilot-female-01', tint=(.33, .36, .2), arms=50,
            key=(30, (1, .96, .9)), fill=(12, (.9, .95, 1)), rim=(24, (.9, .95, 1)), cam=(.06, .02), lens=88),
 'ops': dict(head='male-adult-08', body='police-male-05', tint=(.33, .36, .2), arms=50, hair=dict(n=20000, len=.012, lift=.5),
            key=(17, (.72, .88, 1)), fill=(7, (.45, .75, 1)), rim=(34, (1, .62, .32)), cam=(-.16, .0), lens=88),
 'anchor': dict(head='female-adult-01', body='business-female-03', tan=.55, arms=50,
            key=(32, (1, .96, .92)), fill=(15, (1, .93, .88)), rim=(34, (1, .8, .55)), cam=(.04, .02), lens=88),
 'enemy': dict(head='police-male-02', body='police-male-02', arms=50, dark=.5,
            key=(5, (1, .55, .3)), fill=(1.0, (.5, .7, 1)), rim=(34, (.75, .87, 1)), cam=(0, -.06), lens=85),
}
