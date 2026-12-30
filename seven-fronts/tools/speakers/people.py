"""The speakers: which Rocketbox head on which body, colours, light, framing."""
from mathutils import Vector
P = {
 'pm': dict(head='business-male-06', body='business-male-02', grey=(.8, .5), hair=dict(n=26000, len=.013, lift=.35), arms=52,
            key=(34, (1, .93, .84)), fill=(9, (.9, .94, 1)), rim=(30, (1, .86, .7)), cam=(.10, .02), lens=88),
 'usa': dict(head='business-male-04', body='business-male-01', arms=52, cut=.118, grow=dict(n=42000, part=.026, grey=.42), glasses=.0325,
            key=(32, (1, .95, .88)), fill=(10, (.86, .93, 1)), rim=(26, (.86, .93, 1)), cam=(-.10, .02), lens=88),
 'spox': dict(head='business-female-04', body='pilot-female-01', tint=(.37, .37, .255), arms=50, hair=dict(n=24000, len=.028, lift=.06, flat=1),
            key=(30, (1, .96, .9)), fill=(12, (.9, .95, 1)), rim=(20, (1, .93, .85)), cam=(.06, .02), lens=88),
 'ops': dict(head='male-adult-08', body='police-male-05', tint=(.37, .37, .255), arms=50, hair=dict(n=20000, len=.012, lift=.5),
            key=(24, (1, .93, .86)), fill=(8, (.45, .75, 1)), rim=(30, (1, .66, .38)), cam=(-.16, .0), lens=88),
 'anchor': dict(head='female-adult-01', body='business-female-01', noopa=1, even=1, tan=1., dye=(.40, .27, .19), hair=dict(n=26000, len=.03, lift=.06, flat=1), arms=50,
            key=(32, (1, .96, .92)), fill=(15, (1, .93, .88)), rim=(34, (1, .8, .55)), cam=(.04, .02), lens=88),
 'arab': dict(head='business-male-05', body='business-male-05', hair=dict(n=22000, len=.009, lift=.35), arms=52,
            key=(31, (1, .95, .89)), fill=(13, (.88, .96, 1)), rim=(30, (.72, .95, 1)), cam=(-.06, .02), lens=88),
 'man': dict(head='male-adult-02', body='business-male-03', hair=dict(n=30000, len=.019, lift=.4), arms=52,
            key=(32, (1, .95, .90)), fill=(14, (1, .93, .88)), rim=(32, (1, .80, .55)), cam=(-.05, .02), lens=88),
 'field': dict(head='female-adult-09', body='female-adult-09', tan=.8, dye=(.62, .50, .42), hair=dict(n=24000, len=.028, lift=.06, flat=1), arms=50,
            key=(26, (1, .95, .90)), fill=(16, (.86, .93, 1)), rim=(26, (1, .90, .74)), cam=(.05, .02), lens=88),
 'enemy': dict(head='police-male-02', body='police-male-02', arms=50, dark=.5,
            key=(17, (1, .62, .40)), fill=(2.2, (.5, .7, 1)), rim=(40, (.75, .87, 1)), cam=(0, -.06), lens=85),
}
