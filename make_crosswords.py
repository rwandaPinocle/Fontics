"""Build the themed crosswords in src/data/crosswords/ from the word lists below.

Each puzzle's words all come from one category. For each list the layout search tries
many seeded random orders and keeps the grid that fits the most words, then has the
most crossings, then the smallest area. Every answer must be in public/dict.tsv,
because the game respells it from its pronunciation.

    pnpm crosswords   # this script, then scripts/respell-crosswords.ts to add the clues
"""

import json
import random
import re
from pathlib import Path

OUT = Path('src/data/crosswords')
DICT = Path('public/dict.tsv')
TRIES = 400
MIN_WORDS = 8

# One block per puzzle: a "# Title" line, then "word: hint" lines. The clue each entry shows is the
# model's respelling of the word, added afterwards by scripts/respell-crosswords.ts.
PUZZLES = """
# Colors
red: Color of a stop sign
orange: Color of a pumpkin
yellow: Color of a lemon
green: Color of grass
blue: Color of a clear sky
purple: Color of royalty, made from red and blue
violet: Bluish purple, last in the rainbow
pink: Color of flamingos
brown: Color of chocolate
black: Color of coal
white: Color of fresh snow
silver: Gray color of a shiny coin
magenta: Purplish red ink color

# Fruits
apple: It keeps the doctor away, they say
banana: Long yellow fruit that monkeys love
cherry: Small red fruit with a pit, often on a sundae
grape: Fruit that grows in bunches and becomes wine
lemon: Sour yellow citrus
mango: Sweet tropical fruit with a big flat stone
peach: Fuzzy stone fruit
pear: Fruit shaped like a light bulb
plum: Purple fruit that dries into a prune
melon: Big round fruit, like a cantaloupe
orange: Citrus fruit you peel in segments
coconut: Hairy brown fruit of a palm
kiwi: Brown fuzzy fruit with green flesh

# Vegetables
carrot: Orange root that rabbits love
potato: Root you mash, bake or fry
onion: It makes you cry when you chop it
pepper: Bell-shaped vegetable in red or green
celery: Crunchy green stalks
lettuce: Leafy base of a salad
cabbage: Leafy head used for coleslaw
spinach: Leafy green that made Popeye strong
broccoli: Looks like little green trees
pumpkin: Big orange squash carved at Halloween
radish: Small red root with a peppery bite
turnip: Pale purple-topped root
garlic: Pungent bulb in cloves

# Body parts
head: It sits on top of your neck
shoulder: Joint where your arm meets your body
knee: Joint in the middle of your leg
elbow: Joint in the middle of your arm
finger: One of five on each hand
thumb: Short, thick digit on your hand
ankle: Joint between leg and foot
stomach: Where your food goes after you swallow
heart: Organ that pumps blood
nose: You smell with it
mouth: You eat and speak with it
eyebrow: Line of hair above the eye
wrist: Joint between hand and arm

# Weather
rain: Water falling from clouds
snow: White flakes in winter
thunder: Loud boom after lightning
lightning: Flash in a storm
cloud: White puff in the sky
wind: Moving air
storm: Rough weather with rain and wind
fog: Low cloud that makes it hard to see
hail: Balls of ice falling from the sky
sunshine: Bright light from a clear sky
tornado: Spinning funnel of wind
drizzle: Light, fine rain
breeze: Gentle wind

# Musical instruments
piano: Instrument with 88 keys
guitar: Six-stringed instrument you strum
violin: Small stringed instrument played with a bow
drum: You hit it with sticks
trumpet: Brass instrument with three valves
flute: Woodwind you blow across
harp: Big triangle of strings, played by angels
cello: Large instrument held between the knees
banjo: Twangy instrument of bluegrass
tuba: Biggest brass instrument
clarinet: Black woodwind with a single reed
organ: Instrument with pipes in a church
saxophone: Curvy brass-bodied jazz instrument

# In the kitchen
spoon: Utensil for soup
fork: Utensil with prongs
knife: Utensil for cutting
plate: Flat dish you eat from
bowl: Round dish for cereal
kettle: It whistles when the water boils
oven: Hot box for baking
toaster: Gadget that browns bread
blender: Gadget that makes smoothies
pan: Flat pot for frying
ladle: Big spoon for serving soup
sink: Where you wash the dishes
fridge: Cold box for food

# Clothing
shirt: Top with buttons and a collar
jacket: Short coat
sweater: Knitted top for cold days
scarf: Long strip worn around the neck
gloves: They keep your hands warm
trousers: Pants, in Britain
skirt: Garment that hangs from the waist
dress: One-piece garment for women and girls
socks: You wear them inside your shoes
hat: It goes on your head
coat: Warm outer layer
pajamas: What you wear to bed
apron: Worn while cooking to stay clean

# Sports
soccer: Game played with feet and a round ball
tennis: Racket sport played at Wimbledon
golf: Sport with clubs and eighteen holes
hockey: Sport played with sticks and a puck
baseball: Bat-and-ball game with bases
football: Game with touchdowns
boxing: Sport fought in a ring with gloves
rugby: Rough ball game with scrums
cricket: Bat-and-ball game with wickets
skiing: Racing down snowy slopes
swimming: Racing through the water
archery: Shooting arrows at a target
volleyball: Players spike a ball over a high net

# Jobs
doctor: Medical professional
nurse: Hospital worker who cares for patients
teacher: Classroom professional
farmer: Person who grows crops
pilot: Person who flies a plane
baker: Person who makes bread
lawyer: Person who argues cases in court
plumber: Person who fixes pipes
dentist: Person who checks your teeth
chef: Head cook in a restaurant
painter: Person who works with brushes
soldier: Member of an army
waiter: Person who serves food at tables

# Vehicles
car: Four-wheeled family vehicle
bus: Big vehicle for many passengers
train: It runs on rails
truck: Vehicle for hauling cargo
bicycle: Two-wheeler you pedal
airplane: It flies on wings
helicopter: It flies on spinning rotors
boat: It floats on water
taxi: Car you hire for a ride
tractor: Farm vehicle
scooter: Small two-wheeler
rocket: It blasts off into space
subway: Underground train

# Birds
eagle: Bird on the US seal
robin: Bird with a red breast
sparrow: Small brown common bird
owl: Wise bird of the night
parrot: Bird that can talk
penguin: Bird that can't fly but swims
pigeon: Common city bird
swan: Graceful white bird on a lake
crow: Black bird with a loud caw
duck: Bird that quacks
hawk: Bird of prey with keen eyes
flamingo: Pink bird standing on one leg
ostrich: Biggest bird, which can't fly

# Sea creatures
shark: Fish with sharp teeth and a fin
whale: Biggest sea mammal
dolphin: Smart, playful sea mammal
octopus: Sea creature with eight arms
crab: It walks sideways
lobster: Big red shellfish with claws
jellyfish: See-through sea creature that stings
starfish: Five-armed sea creature
seal: Sea mammal that barks
squid: Ten-armed creature that squirts ink
oyster: Shellfish that can make a pearl
shrimp: Small shellfish, often grilled
turtle: Reptile with a shell

# Insects
ant: Tiny worker in a colony
bee: It makes honey
butterfly: Colorful insect that was a caterpillar
beetle: Insect with a hard shell
mosquito: Biting insect that buzzes at night
fly: Pest that buzzes around food
moth: Night insect drawn to lamps
wasp: Stinging insect with a narrow waist
cricket: Insect that chirps
grasshopper: Big jumping insect
ladybug: Red insect with black spots
termite: Insect that eats wood
flea: Tiny jumper on a dog

# Trees
oak: Tree that grows from an acorn
pine: Evergreen with needles and cones
maple: Tree whose sap makes syrup
birch: Tree with white bark
willow: Tree that weeps
elm: Shady tree of old streets
cedar: Fragrant wood for chests
palm: Tree on a tropical beach
ash: Tree whose name is also what's left of a fire
spruce: Evergreen often used at Christmas
cherry: Tree that blossoms pink in spring
redwood: Giant tree of California
beech: Smooth gray-barked tree

# Flowers
rose: Red flower of romance
tulip: Cup-shaped flower from Holland
daisy: White petals around a yellow center
lily: Trumpet-shaped flower, often white
sunflower: Tall flower that follows the sun
orchid: Exotic flower grown indoors
violet: Small purple flower
daffodil: Yellow flower of spring
poppy: Red flower of remembrance
lavender: Purple flower with a calming scent
iris: Flower that shares a name with part of the eye
lilac: Fragrant purple shrub blossom
dandelion: Yellow weed that turns into a puff

# Countries
france: Country of the Eiffel Tower
spain: Country of flamenco
italy: Boot-shaped country
germany: Country of Berlin
china: Country of the Great Wall
japan: Land of the rising sun
mexico: Country south of Texas
canada: Country of the maple leaf
brazil: Biggest country in South America
egypt: Country of the pyramids
india: Country of the Taj Mahal
russia: Biggest country in the world
peru: Country of Machu Picchu

# Space
sun: Our nearest star
moon: It orbits the earth
mars: The red planet
venus: Hottest planet
earth: Our home planet
jupiter: Biggest planet
saturn: Planet with famous rings
comet: Icy visitor with a tail
star: Twinkling light in the night sky
galaxy: Billions of stars together
orbit: Path around a planet
asteroid: Rocky body in a belt between Mars and Jupiter
planet: World that circles a star

# Shapes
circle: Round shape
square: Four equal sides
triangle: Three-sided shape
rectangle: Shape of a door
oval: Egg shape
diamond: Shape of a baseball infield
star: Shape with five points
heart: Shape on a valentine
cube: Box with six square faces
sphere: Round ball shape
cone: Shape of an ice cream holder
pyramid: Egyptian tomb shape
hexagon: Six-sided shape

# Numbers
one: First counting number
two: Number of a pair
three: Number of wheels on a tricycle
four: Number of legs on a dog
five: Fingers on one hand
six: Half a dozen
seven: Days in a week
eight: Legs on a spider
nine: Number of innings in baseball
ten: Fingers in all
eleven: Players on a soccer team
twelve: A dozen
twenty: Score

# Family
mother: Mom
father: Dad
sister: Female sibling
brother: Male sibling
aunt: Your parent's sister
uncle: Your parent's brother
cousin: Child of your aunt or uncle
niece: Daughter of your sibling
nephew: Son of your sibling
grandma: Your parent's mother
daughter: Female child
son: Male child
twin: Sibling born at the same time

# Furniture
chair: You sit on it
table: You eat at it
sofa: Long cushioned seat for the living room
bed: You sleep in it
desk: Work table with drawers
shelf: Board on the wall for books
dresser: Chest of drawers for clothes
stool: Seat with no back
bench: Long seat in a park
couch: Another word for a sofa
mirror: You see yourself in it
cabinet: Cupboard with shelves and doors
wardrobe: Big cupboard for hanging clothes

# Tools
hammer: It drives nails
saw: It cuts wood with teeth
drill: It bores holes
wrench: It turns nuts and bolts
pliers: Two-handled gripping tool
shovel: You dig with it
rake: It gathers leaves
ladder: You climb it to reach high places
axe: It chops wood
chisel: Sharp tool for carving
screwdriver: It turns screws
tape: Sticky roll, or a measure
level: Tool with a bubble to check things are flat

# Feelings
happy: Feeling joyful
sad: Feeling down
angry: Feeling mad
afraid: Feeling scared
proud: Pleased with what you did
jealous: Wanting what someone else has
nervous: Jittery before a test
lonely: Wishing you had company
bored: Feeling there's nothing to do
excited: Thrilled about what's coming
calm: Peaceful and relaxed
grumpy: In a bad mood
surprised: Caught off guard

# School
teacher: Grown-up at the front of the class
pencil: Writing tool with an eraser
eraser: It rubs out mistakes
desk: Where a student sits and works
lesson: What a teacher teaches
homework: Assignments done at home
recess: Break to play outside
library: Room full of books to borrow
ruler: Straight edge marked in inches
chalk: White stick for the blackboard
test: Exam
lunch: Midday meal in the cafeteria
backpack: Bag for carrying books

# Desserts
cake: Birthday treat with candles
pie: Treat with a crust, like apple or pumpkin
cookie: Baked treat, sometimes with chocolate chips
brownie: Fudgy chocolate square
pudding: Creamy dessert in a cup
cupcake: Small frosted cake
candy: Sweets
fudge: Soft chocolate candy
custard: Sweet egg cream
sundae: Ice cream with toppings
donut: Fried ring with a hole
waffle: Grid-patterned batter treat
cheesecake: Creamy cake on a crumb crust

# Drinks
water: Clear drink from the tap
milk: White drink from a cow
juice: Drink squeezed from fruit
coffee: Morning brew from beans
tea: Brew from leaves
soda: Fizzy sweet drink
lemonade: Sour, sweet summer drink
cocoa: Hot chocolate drink
shake: Thick blended milk drink
wine: Drink made from grapes
beer: Drink brewed from hops
cider: Drink made from apples
punch: Party drink in a big bowl

# Breakfast
egg: Fried, scrambled or boiled
bacon: Crispy strips from a pig
toast: Browned bread
cereal: Flakes in a bowl of milk
pancake: Flat cake with syrup
oatmeal: Hot porridge of oats
yogurt: Creamy cultured milk
sausage: Breakfast link
muffin: Cup-shaped baked good
bagel: Ring of bread with cream cheese
butter: Spread on toast
honey: Sweet spread made by bees
jam: Fruit spread

# Pets
dog: Man's best friend
cat: Pet that purrs
hamster: Small pet that runs on a wheel
rabbit: Pet with long ears
goldfish: Orange pet in a bowl
parrot: Pet bird that talks
turtle: Slow pet with a shell
puppy: Young dog
kitten: Young cat
mouse: Tiny pet with a long tail
pony: Small horse
lizard: Scaly pet that likes a heat lamp
snake: Pet with no legs

# Wild animals
lion: King of the jungle
tiger: Big striped cat
elephant: Animal with a trunk
giraffe: Animal with the longest neck
zebra: Striped horse of Africa
monkey: Animal that swings from trees
gorilla: Biggest ape
bear: Big furry animal that hibernates
wolf: Animal that howls at the moon
fox: Clever animal with a bushy tail
deer: Animal with antlers
kangaroo: Hopping animal with a pouch
rhino: Animal with a horn on its nose

# Rooms of a house
kitchen: Room for cooking
bedroom: Room for sleeping
bathroom: Room with a tub
attic: Room under the roof
basement: Room below ground
garage: Room for the car
hall: Passage between rooms
closet: Small room for clothes
pantry: Room for food storage
porch: Covered area by the front door
study: Room for reading and work
nursery: Room for a baby
cellar: Underground room for wine

# Games
chess: Game with kings, queens and knights
checkers: Game where you jump your opponent's pieces
poker: Card game with bluffing
bingo: Game where you call numbers
dominoes: Game with spotted tiles
tag: Playground game where you're it
marbles: Game with small glass balls
cards: Deck for playing games
dice: Cubes you roll
puzzle: Pieces that fit together
hopscotch: Game of hopping on chalk squares
darts: Game of throwing at a board
bowling: Game of knocking down pins

# Dances
waltz: Ballroom dance in three-four time
tango: Passionate dance from Argentina
salsa: Latin dance, or a spicy dip
ballet: Dance on tiptoe
polka: Bouncy dance to accordion music
disco: Dance style of the seventies
mambo: Cuban dance with a big-band beat
samba: Dance of the Rio carnival
swing: Big-band dance style
jig: Lively Irish dance
foxtrot: Smooth ballroom dance named for an animal
flamenco: Spanish dance with clapping
hula: Hawaiian dance with swaying hips

# Gemstones
diamond: Hardest gem
ruby: Red gem
emerald: Green gem
sapphire: Blue gem
pearl: Gem made by an oyster
opal: Milky gem with flashes of color
jade: Green stone prized in China
amber: Fossil resin, sometimes with bugs inside
topaz: Yellow gem
garnet: Deep red gem
crystal: Clear sparkling stone
onyx: Black stone
turquoise: Blue-green stone

# Herbs and spices
salt: It's on the table next to pepper
pepper: It's on the table next to salt
garlic: Clove that keeps vampires away
ginger: Spicy root
cinnamon: Spice on apple pie and toast
basil: Herb in pesto
mint: Fresh herb in toothpaste flavor
parsley: Curly herb used as a garnish
thyme: Herb that sounds like time
sage: Herb, or a wise person
nutmeg: Spice on eggnog
vanilla: Flavor from a bean
mustard: Yellow condiment from seeds

# Landscapes
mountain: Very tall landform
valley: Low land between hills
river: Flowing water to the sea
lake: Body of water with land all around
desert: Dry, sandy land
forest: Land covered in trees
island: Land with water all around
canyon: Deep gorge, like the Grand one
hill: Small mountain
volcano: Mountain that erupts
glacier: River of ice
beach: Sandy shore
swamp: Wet, muddy land

# Fantasy creatures
dragon: Fire-breathing beast
unicorn: Horse with one horn
fairy: Tiny winged being
giant: Huge being from beanstalk country
wizard: Man who casts spells
witch: Woman on a broomstick
elf: Santa's helper
ghost: Spirit that says "boo"
vampire: Creature that drinks blood
troll: Creature under a bridge
goblin: Ugly little mischief-maker
mermaid: Half woman, half fish
ogre: Brutish giant

# At the beach
sand: Grains on the shore
wave: Water rolling in
shell: Find it on the shore and hear the sea
towel: You dry off with it
umbrella: It gives shade
sunscreen: Lotion against burns
bucket: Pail for a sandcastle
surf: Ride the waves
tide: It comes in and goes out
seagull: Noisy bird by the sea
pier: Walkway out over the water
lifeguard: Person who watches the swimmers
pail: Bucket for carrying sand

# Camping
tent: Shelter you pitch
campfire: Blaze to roast marshmallows over
lantern: Light you carry
compass: It points north
backpack: Bag on a hiker's back
canoe: Boat you paddle
map: Guide to the trail
trail: Path through the woods
hike: Long walk
firewood: Logs for the blaze
flashlight: Battery-powered torch
marshmallow: Gooey treat on a stick
cabin: Small wooden house in the woods

# Music styles
rock: Music with electric guitars
pop: Music in the charts
jazz: Music with improvised solos
blues: Sad music from the Mississippi Delta
country: Music of Nashville
reggae: Music from Jamaica
opera: Drama sung on stage
folk: Traditional music, often acoustic
soul: Music of Motown
punk: Loud, fast, rebellious rock
disco: Dance music with a mirror ball
gospel: Church music
funk: Groovy music with a strong bass line

# Baked goods
bread: Loaf for sandwiches
roll: Small round of bread
bagel: Boiled-then-baked bread ring
muffin: Cup-shaped breakfast bake
croissant: Flaky crescent pastry
biscuit: Fluffy bread served with gravy
scone: British teatime bake
pretzel: Twisted salty bread
cracker: Thin crisp wafer
bun: Sweet roll, or a hairdo
pastry: Flaky dough
loaf: Whole unit of bread
tart: Open pie

# Cooking
bake: Cook in the oven
boil: Heat until bubbling
fry: Cook in hot oil
roast: Cook a chicken in the oven
grill: Cook over flames
stir: Mix with a spoon
chop: Cut into pieces
peel: Take the skin off
slice: Cut into thin pieces
whisk: Beat eggs quickly
simmer: Cook just below a boil
steam: Cook with vapor
melt: Turn butter to liquid

# Winter
snow: White stuff that falls
ice: Frozen water
sled: Ride down a snowy hill
skate: Glide on ice
mitten: Glove without fingers
scarf: Wrap for a cold neck
snowman: Figure with a carrot nose
icicle: Spike of ice hanging from a roof
frost: Icy coating on the morning grass
blizzard: Heavy snowstorm
fireplace: Where to warm up indoors
cocoa: Hot drink by the fire
shovel: Tool for clearing the driveway

# Halloween
pumpkin: Jack-o'-lantern
ghost: Spooky spirit
witch: Woman with a pointed hat
candy: Treats from trick-or-treating
costume: Outfit you wear to dress up
bat: Night flyer of caves
spider: Creature that spins a web
skeleton: Bony figure
mask: Disguise for your face
broom: A witch flies on it
zombie: Walking dead
cauldron: Witch's pot
haunted: Full of ghosts

# Birthday party
cake: Dessert with candles
candle: Blow it out and make a wish
balloon: Inflated decoration
present: Wrapped gift
party: Celebration
card: Greeting with a message
games: Party activities
ribbon: Bow on a gift
clown: Party entertainer with a red nose
song: "Happy Birthday to You," for one
guests: People you invite
wish: What you make when you blow out the candles
hat: Pointy party ___

# Farm animals
cow: Animal that moos
pig: Animal that oinks
sheep: Animal that baas
goat: Animal with a beard that eats anything
horse: Animal that neighs
chicken: Bird that clucks
rooster: Bird that crows at dawn
donkey: Animal that brays
duck: Bird on the farm pond
turkey: Bird for Thanksgiving
lamb: Young sheep
calf: Young cow
goose: Honking farm bird

# Toys
doll: Toy person
ball: Round toy you throw
kite: Toy you fly in the wind
yoyo: Toy on a string that goes up and down
blocks: Toy cubes for building
puzzle: Picture in pieces
robot: Mechanical toy
teddy: ___ bear
top: Toy that spins
rattle: Baby's noisy toy
crayon: Waxy coloring stick
slinky: Spring that walks down stairs
puppet: Toy you work with your hand or strings

# Fish
salmon: Pink fish that swims upstream
tuna: Big fish in a can
trout: Freshwater fish with speckles
cod: White fish in fish and chips
bass: Fish that's also a low voice
carp: Big pond fish
herring: Silvery fish, sometimes red
sardine: Small fish packed in a tin
catfish: Fish with whiskers
swordfish: Fish with a long pointed bill
goldfish: Pet fish in a bowl
eel: Snakelike fish
halibut: Big flat fish

# Science
atom: Smallest unit of an element
cell: Smallest unit of life
energy: Ability to do work
gravity: Force that pulls things down
magnet: It attracts iron
experiment: Test in a lab
microscope: Tool for seeing tiny things
oxygen: Gas we breathe
fossil: Ancient remains in rock
laser: Beam of focused light
theory: Explanation in science
chemical: Substance used in a lab
germ: Tiny bug that makes you sick

# Kings and castles
king: Ruler with a crown
queen: King's wife
prince: King's son
princess: King's daughter
knight: Armored warrior on horseback
castle: Fortress with towers
crown: Royal headwear
throne: Royal seat
moat: Water around a castle
tower: Tall part of a castle
sword: Knight's weapon
dragon: Beast a knight might slay
jester: Court joker
"""


def load_dict():
    words = set()
    for line in DICT.read_text().splitlines():
        words.add(line.split('\t', 1)[0])
    return words


def parse():
    out = []
    for block in PUZZLES.strip().split('\n# '):
        lines = block.lstrip('# ').strip().splitlines()
        title, rows = lines[0].strip(), lines[1:]
        words = []
        for r in rows:
            w, c = r.split(':', 1)
            words.append((w.strip(), c.strip()))
        out.append((title, words))
    return out


def try_place(grid, cells_dir, word, r, c, d):
    """Return the number of crossings if word fits at (r, c) going d (0 across, 1 down), else -1."""
    dr, dc = (0, 1) if d == 0 else (1, 0)
    n = len(word)
    if grid.get((r - dr, c - dc)) or grid.get((r + dr * n, c + dc * n)):
        return -1
    cross = 0
    for i, ch in enumerate(word):
        p = (r + dr * i, c + dc * i)
        have = grid.get(p)
        if have:
            if have != ch or d in cells_dir[p]:
                return -1
            cross += 1
        else:
            # side neighbours must be empty, or the new letter would touch a parallel word
            for s in (1, -1):
                if grid.get((p[0] + dc * s, p[1] + dr * s)):
                    return -1
    return cross if cross < n else -1


def place(grid, cells_dir, word, r, c, d):
    dr, dc = (0, 1) if d == 0 else (1, 0)
    for i, ch in enumerate(word):
        p = (r + dr * i, c + dc * i)
        grid[p] = ch
        cells_dir.setdefault(p, set()).add(d)


def build(words, rnd):
    order = words[:]
    rnd.shuffle(order)
    order.sort(key=lambda w: -len(w[0]) + rnd.random() * 3)
    grid, cells_dir, placed = {}, {}, []
    first = order[0][0]
    place(grid, cells_dir, first, 0, 0, 0)
    placed.append((order[0], 0, 0, 0))
    left = order[1:]
    progress = True
    while left and progress:
        progress = False
        for item in list(left):
            w = item[0]
            options = []
            for (pr, pc), ch in list(grid.items()):
                for i, wc in enumerate(w):
                    if wc != ch:
                        continue
                    for d in (0, 1):
                        r, c = (pr, pc - i) if d == 0 else (pr - i, pc)
                        k = try_place(grid, cells_dir, w, r, c, d)
                        if k > 0:
                            rs = [p[0] for p in grid] + [r, r + (len(w) - 1) * d]
                            cs = [p[1] for p in grid] + [c, c + (len(w) - 1) * (1 - d)]
                            area = (max(rs) - min(rs) + 1) * (max(cs) - min(cs) + 1)
                            options.append((-k, area, rnd.random(), r, c, d))
            if options:
                _, _, _, r, c, d = min(options)
                place(grid, cells_dir, w, r, c, d)
                placed.append((item, r, c, d))
                left.remove(item)
                progress = True
    rs = [p[0] for p in grid]
    cs = [p[1] for p in grid]
    h, wd = max(rs) - min(rs) + 1, max(cs) - min(cs) + 1
    crossings = sum(1 for v in cells_dir.values() if len(v) == 2)
    score = (len(placed), crossings, -h * wd, -abs(h - wd))
    return score, placed, min(rs), min(cs), h, wd


def finish(idx, title, best):
    _, placed, r0, c0, h, w = best
    grid = [['.'] * w for _ in range(h)]
    for (word, _), r, c, d in placed:
        for i, ch in enumerate(word):
            rr, cc = (r - r0, c - c0 + i) if d == 0 else (r - r0 + i, c - c0)
            grid[rr][cc] = ch
    starts = {}
    for (word, clue), r, c, d in placed:
        starts.setdefault((r - r0, c - c0), []).append((d, word, clue))
    entries, num = [], 0
    for rr in range(h):
        for cc in range(w):
            if (rr, cc) not in starts:
                continue
            num += 1
            for d, word, clue in sorted(starts[(rr, cc)]):
                entries.append({'number': num, 'direction': 'across' if d == 0 else 'down',
                                'row': rr, 'col': cc, 'answer': word, 'hint': clue})
    entries.sort(key=lambda e: (e['direction'] != 'across', e['number']))
    slug = re.sub(r'[^a-z]+', '-', title.lower()).strip('-')
    return f'{idx:02d}-{slug}.json', {
        'id': idx, 'title': title, 'width': w, 'height': h,
        'grid': [''.join(row) for row in grid], 'entries': entries,
    }


def main():
    dictionary = load_dict()
    puzzles = parse()
    missing = [(t, w) for t, ws in puzzles for w, _ in ws if w not in dictionary]
    if missing:
        raise SystemExit('not in dict.tsv: ' + ', '.join(f'{w} ({t})' for t, w in missing))
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob('*.json'):
        old.unlink()
    for idx, (title, words) in enumerate(puzzles, 1):
        rnd = random.Random(idx)
        best = max((build(words, rnd) for _ in range(TRIES)), key=lambda b: b[0])
        name, data = finish(idx, title, best)
        if len(data['entries']) < MIN_WORDS:
            raise SystemExit(f'{title}: only {len(data["entries"])} words fit')
        (OUT / name).write_text(json.dumps(data, indent=2) + '\n')
        print(f'{name:32} {len(data["entries"]):2}/{len(words)} words  {w_h(data)}')


def w_h(d):
    return f'{d["width"]}x{d["height"]}'


if __name__ == '__main__':
    main()
