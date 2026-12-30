// A style is a writing brief plus the look and sound that go with it. Add a line here and it appears in Discord.
// Every style may invent new characters, places and moves for each video.
export const STYLES = {}
const group = (name, base, list) => {
  for (const [key, title, brief, extra] of list) STYLES[key] = { group: name, name: title, invent: true, voice: 'classic', music: 'dark', ...base, brief, ...extra }
}

group('Anything', {}, [
  ['anything3d', '3D, any topic', 'Follow the topic wherever it goes, in any genre.'],
  ['anything', '2D cartoon, any topic', 'Follow the topic wherever it goes, in any genre.', { look: 'flat', voice: 'girl', music: 'happy' }],
])

group('Aura Reel', { voice: 'deep', music: 'dark', captions: 'word' }, [
  ['aura', 'Aura Reel (Tiny Move, Huge VFX)', 'A calm, stoic hero does almost nothing (a tap, a yawn, one step, a handshake) and the entire world erupts with massive VFX. Open at 0.0s with action on screen, build to a silent 3-5s impact spectacle with fx=slow,fx=flash,fx=impact,fx=drop, and end with the loud one saying "Sorry." before looping back to line 1.'],
  ['auratown', 'Aura: In This Town', 'Open with "In this town, you never..." followed by a strange rule about a calm hero. Loud trouble breaks the rule, a kind bystander warns them, the hero makes one tiny calm move, and the whole town/sky reacts violently before looping back to line 1.'],
  ['auramonster', 'Aura: Giant / Monster', 'A colossal dark monster or giant rises behind the town (time=blood or time=storm). Everyone runs and looks up in terror, the hero stays dead calm, takes one slow jump (fx=slow, cam=low), touches it once, and a massive shockwave clears the sky (fx=impact,fx=flash,fx=drop).'],
  ['auragiant', 'Aura: Handshake Breaks Planet', 'Two characters meet for something ordinary (a handshake, a high-five, a pat on the shoulder). Slow motion before contact (fx=slow), 3-frame flash (fx=flash), then the shockwave cracks the ground, sends debris flying, and shifts the sky mood (cam=crash,cam=wide).'],
  ['aurasneeze', 'Aura: Tiny Accident Chaos', 'A sleepy or bored hero does an innocent tiny act (a sneeze, a blink, dropping a spoon) and it triggers apocalyptic comedy — windows burst, cars fly, snow buries the whole street (fx=snow,fx=flash,fx=impact). End on a funny calm line.'],
  ['auraparty', 'Aura: Quiet Hero at Party', 'A loud crowded party with banners and lights (fx=party). Everyone ignores or laughs at the quiet hero until one tiny move freezes the whole room, shatters the beat drop (fx=drop,fx=confetti), and leaves everyone stunned in close-up.'],
])

group('Roblox 3D', {}, [
  ['town', 'In This Town', 'Open with "In this town," and one strange rule everybody obeys. Show the rule in action, then the narrator breaks it or finds out why it exists. Put the rule on a sign or screen in one scene.', { voice: 'rant' }],
  ['leftout', 'Everyone but me', 'Open with "In this town, everyone ... except me." Three quick scenes of the hero left out, a secret skill practised alone, then a public moment where everyone sees it. End on the face of the one who doubted most.', { voice: 'girl', music: 'happy', captions: 'word' }],
  ['childhood', 'Childhood story', 'A first person memory from childhood that turns out to mean something else.', { voice: 'girl', music: 'happy' }],
  ['forget', 'You forget everything when...', 'Open with "In this town, you forget everything when you turn..." and an age. Count down to the birthday: the cake, a clock near midnight, a note written where it cannot be lost, one thing the hero refuses to forget. The last line shows whether it worked.', { voice: 'rant' }],
  ['countdown', 'Midnight countdown', 'Something happens at midnight. Every scene is a later time, shown on a clock or sign, and the hero gets closer to stopping it.'],
  ['showdown', 'Big game showdown', 'A school or town match on a court or field with a crowd and a scoreboard. The underdog is one point behind. Low hero shots, reaction close-ups, one impossible last move.', { voice: 'rant', music: 'happy', captions: 'word' }],
  ['party', 'Party gone wrong', 'A party with banners and balloons (fx=party) where one guest is not who they say. Plant one odd detail early.', { voice: 'girl', music: 'funny' }],
  ['talent', 'Secret talent', 'Everyone laughs at the hero until the talent show. Build the silence before the reveal, then three shocked faces.', { music: 'happy', captions: 'word' }],
  ['loop', 'Same day again', 'The hero relives one day. Repeat one exact line three times, each time with one thing changed, until the loop breaks.'],
  ['pov', 'POV story', 'Start with "POV:" and put the viewer inside one tense or funny situation.'],
  ['school', 'School story', 'A school day where one odd thing happens to the hero in front of everyone.', { voice: 'girl', music: 'happy' }],
  ['family', 'Family drama', 'An unfair moment at home, the hero is underestimated, a warm or sharp payoff.', { voice: 'girl', music: 'happy' }],
  ['horror', 'Horror', 'Quiet dread that grows. One rule, one broken rule, one last line that makes the first line worse.', { voice: 'deep' }],
  ['mystery', 'Mystery', 'A small impossible detail, two clues, a fair twist the viewer could have guessed.'],
  ['betrayal', 'Betrayal', 'A trusted friend hides something. Plant one clue early, then reveal it.', { voice: 'rant' }],
  ['powers', 'Superpowers', 'The hero is mocked for a weak power that turns out to be the strongest.'],
  ['apocalypse', 'Apocalypse', 'The world changes in one day. One character has one choice to make.', { voice: 'deep' }],
  ['alternate', 'Alternate reality', 'Everything is normal except one rule of the world. Show the consequences.'],
  ['roleplay', 'Funny roleplay', 'Players act out an everyday job and it goes wrong fast.', { voice: 'rant', music: 'funny' }],
  ['gametips', 'Game tutorial', 'Teach one general, true game skill as a short acted example. Never invent game features.', { music: 'happy' }],
  ['myth', 'Game myth', 'An original urban legend inside a block game, clearly told as a story.', { voice: 'deep' }],
  ['secret', 'Hidden secret', 'A player finds a secret room in an original game world, clearly fiction.'],
  ['challenge', 'Challenge', 'One rule, rising difficulty, a surprising winner.', { voice: 'rant', music: 'funny' }],
  ['emotional', 'Emotional story', 'A small act of kindness that pays off much later. Gentle and unhurried.'],
  ['series', 'Cinematic mini-series', 'One episode of an ongoing story that ends on a cliffhanger. Add series: and part: lines.'],
])

group('Stickman', { look: 'stickman' }, [
  ['stick', 'Stickman story', 'A simple story with clear physical action in every line.'],
  ['sticksurvive', 'Stickman survival', 'Stranded with three items. Every line is a decision with a cost.'],
  ['stickhorror', 'Stickman horror', 'Something copies every move the stickman makes, a little late.', { voice: 'deep' }],
  ['stickhistory', 'Stickman history', 'One true, well established historical event acted out.'],
  ['stickcomedy', 'Stickman comedy', 'Physical comedy: a simple task fails in bigger and bigger ways.', { voice: 'rant', music: 'funny' }],
  ['stickpsych', 'Stickman psychology', 'One well established idea from psychology shown as a tiny scene. No diagnoses.'],
  ['stickhero', 'Stickman superhero', 'An unlikely hero saves the day in an unexpected way.', { music: 'happy' }],
  ['stickwar', 'Stickman battle simulation', 'Two fictional armies with different tactics. Cartoon action, no gore.'],
  ['stickevolve', 'Stickman evolution', 'The same stickman levels up through stages, each with one new ability.', { music: 'happy' }],
  ['sticklearn', 'Stickman explains', 'One true idea taught with one example.', { music: 'happy' }],
  ['stickfight', 'Stickman versus', 'Two fighters with opposite powers. Keep the viewer guessing who wins. No gore.'],
  ['stickaction', 'Stickman action film', 'A chase with cinematic camera changes and one clever escape.'],
])

group('Minecraft', { look: 'blocks' }, [
  ['blockstory', 'Block world film', 'A cinematic story in a world made of blocks, with original characters.'],
  ['villagers', 'Villager story', 'Village folk with big opinions deal with one strange visitor.', { voice: 'rant', music: 'funny' }],
  ['blockhorror', 'Block world horror', 'Something builds at night while the builder sleeps.', { voice: 'deep' }],
  ['blockciv', 'Civilization evolution', 'A village grows through ages. One choice in each age.'],
  ['blocksurvive', 'Block world survival', 'Survival in a world made of blocks: night is coming and supplies are low.', { voice: 'deep' }],
  ['blocklore', 'World lore', 'An old legend of a block world, told with one ruin as proof.', { voice: 'deep' }],
  ['blockskit', 'Block world skit', 'Two neighbours, one tiny argument, a huge overreaction.', { voice: 'rant', music: 'funny' }],
  ['blockfunny', 'Noob vs pro', 'A beginner and an expert build the same thing. The beginner wins in an unexpected way.', { voice: 'rant', music: 'funny' }],
  ['blockchallenge', 'Block world challenge', 'Survive with one absurd restriction.', { voice: 'rant', music: 'funny' }],
  ['blockalt', 'Block world what-if', 'One rule of the block world is flipped. Show what breaks.'],
])

group('Cartoon', { look: 'flat', voice: 'girl', music: 'happy' }, [
  ['flat', '2D cartoon skit', 'A short comedy between two or three characters. Mostly spoken lines, a clear punchline.'],
  ['toon', '3D cartoon story', 'A bright, warm story with big feelings and a clear ending.', { look: 'cartoon' }],
  ['toonfun', 'Animated comedy', 'One bad idea, followed to its funniest end.'],
  ['toonfeel', 'Emotional cartoon', 'A quiet story about missing someone, ending with hope.', { music: 'dark' }],
  ['toonfamily', 'Cartoon family story', 'A family tries something ordinary and learns something.'],
  ['toonseries', 'Cartoon mini-series', 'One episode with recurring characters and a cliffhanger. Add series: and part: lines.'],
  ['skit', 'Character skit', 'Two very different characters stuck with one job.'],
  ['surreal', 'Surreal comedy', 'Dream logic treated as completely normal.'],
  ['memes', 'Animated meme', 'An original relatable situation: setup in one line, reaction, twist.', { voice: 'rant', music: 'funny' }],
])

group('Knowledge', { music: 'happy' }, [
  ['science', 'Science', 'One surprising, well established fact about science, explained with one concrete example acted out. Only state facts you are sure of.'],
  ['history', 'History', 'One surprising, well established fact about history, explained with one concrete example acted out. Only state facts you are sure of.'],
  ['geography', 'Geography', 'One surprising, well established fact about geography, explained with one concrete example acted out. Only state facts you are sure of.'],
  ['psychology', 'Psychology', 'One surprising, well established fact about psychology, explained with one concrete example acted out. Only state facts you are sure of.'],
  ['anatomy', 'Human body', 'One surprising, well established fact about the human body, explained with one concrete example acted out. Only state facts you are sure of.'],
  ['space', 'Space', 'One surprising, well established fact about space, explained with one concrete example acted out. Only state facts you are sure of.'],
  ['animals', 'Animals', 'One surprising, well established fact about animals, explained with one concrete example acted out. Only state facts you are sure of.'],
  ['technology', 'Technology', 'One surprising, well established fact about technology, explained with one concrete example acted out. Only state facts you are sure of.'],
  ['ai', 'AI', 'One surprising, well established fact about artificial intelligence, explained with one concrete example acted out. Only state facts you are sure of.'],
  ['business', 'Business', 'One surprising, well established fact about business, explained with one concrete example acted out. Only state facts you are sure of.'],
  ['facts', 'Interesting facts', 'One surprising, well established fact about the everyday world, explained with one concrete example acted out. Only state facts you are sure of.'],
  ['whatif', 'What if', 'One impossible change to the world and its consequences, step by step. Say it is a thought experiment.'],
  ['realmystery', 'Real mysteries', 'A well documented unsolved question. Separate what is known from guesses.', { music: 'dark' }],
  ['flatfacts', '2D explainer', 'One true, well established fact acted out as a small cartoon scene.', { look: 'flat' }],
])

group('Narrator', {}, [
  ['reddit', 'Forum-style story', 'An original first person story in the style of an online forum post. Clearly fiction.'],
  ['nhorror', 'Horror narration', 'A slow first person account of one wrong night.', { voice: 'deep' }],
  ['nhistory', 'Historical story', 'A true, well documented moment told through one person. No invented quotes from real people.', { voice: 'deep' }],
  ['nsurvive', 'Survival story', 'A fictional person against weather and time.', { voice: 'deep' }],
  ['confession', 'Fictional confession', 'A first person confession about a small secret that grew. Clearly fiction.', { voice: 'girl', music: 'happy' }],
  ['nmystery', 'Mystery narration', 'A narrator walks through an odd case and leaves one detail for the end.'],
  ['npov', 'Fictional POV', 'Second person: "You wake up and..."'],
  ['nfeel', 'Emotional narration', 'A letter that arrived years late.'],
  ['minidoc', 'Mini-documentary', 'A true topic in three beats: the question, what happened, why it matters. Only facts you are sure of.'],
  ['lesson', 'Life lesson', 'A tiny parable with no preaching at the end.'],
  ['truestory', 'True story', 'A well known, documented true event. Name the kind of source in the caption. If unsure of facts, pick another event.'],
])

group('Comedy', { voice: 'rant', music: 'funny' }, [
  ['troll', 'NPC trolling', 'Someone who only repeats set phrases drives another character mad, then breaks the script.'],
  ['gaming', 'Gaming comedy', 'Familiar gaming frustration in an original world.'],
  ['twist', 'Unexpected twist', 'A normal setup whose last line changes everything.'],
  ['absurd', 'Absurdist animation', 'An impossible problem solved in an even less possible way.'],
  ['funny', 'Funny skit', 'An absurd first line, rising confusion, a punchline in the last line.'],
  ['parody', 'Parody', 'A gentle original parody of a genre, never of a real person or a named work.'],
  ['expect', 'Expectation vs reality', 'Show the dream, then the real thing, three times, the last biggest.'],
  ['reaction', 'Character reactions', 'One event, three very different reactions.'],
  ['rage', 'Gaming rage', 'A player loses at the last second, again. Cartoon fury, no insults.'],
])

group('UI and tech', { look: 'flat', music: 'happy' }, [
  ['apptut', 'App tutorial', 'Three clear steps to get one thing done on a phone. Draw screens, windows and buttons as new places. Never invent features of real products.'],
  ['webtut', 'Website tutorial', 'Three clear steps on a made-up website. Draw screens, windows and buttons as new places. Never invent features of real products.'],
  ['aitools', 'AI tool tips', 'One honest, general tip for using AI tools well. Draw screens, windows and buttons as new places. Never invent features of real products.'],
  ['software', 'Software demo', 'A problem, the feature that solves it, the result. Draw screens, windows and buttons as new places. Never invent features of real products.'],
  ['coding', 'Coding explainer', 'One programming idea with one tiny example. Draw screens, windows and buttons as new places. Never invent features of real products.'],
  ['uimotion', 'UI animation', 'Buttons and windows that act like characters. Draw screens, windows and buttons as new places. Never invent features of real products.'],
  ['dashboard', 'Animated dashboard', 'Three numbers go up or down and a character reacts. Label numbers as examples. Draw screens, windows and buttons as new places. Never invent features of real products.'],
  ['compare', 'Tech comparison', 'Two approaches, one fair trade-off each. Draw screens, windows and buttons as new places. Never invent features of real products.'],
])

group('More', { look: 'flat', music: 'happy' }, [
  ['anime', 'Anime-inspired', 'An original hero, one dramatic moment, speed lines. No existing anime characters.', { music: 'dark' }],
  ['satisfying', 'Satisfying', 'Things that fit, sort and line up perfectly. Very few words; most lines have hold=2.'],
  ['asmr', 'Calm and cosy', 'A slow, quiet scene with soft short sentences.', { music: 'none', voice: 'girl' }],
  ['sim', 'Simulation', 'Put 100 of something in one place and follow what happens. Say it is imagined.'],
  ['maps', 'Animated map', 'A journey across a drawn map. Draw each stop of the map as a new place. Only true geography.'],
  ['rankings', 'Ranking', 'Top three countdown with a surprising number one. Use fx=number:3, 2, 1.'],
  ['sports', 'Sports', 'A fictional match decided in the last second.'],
  ['food', 'Food', 'Ingredients as characters make one real dish.'],
  ['bizstory', 'Business story', 'A fictional tiny shop solves one problem.'],
  ['textmsg', 'Text messages', 'A story told as a chat. Draw a phone screen with large message bubbles as a new place for each beat.', { music: 'dark' }],
  ['kinetic', 'Kinetic typography', 'One strong idea in short punchy lines, with places made of big shapes and words.'],
  ['infographic', 'Infographic', 'Three facts as drawn charts and icons, each a new place. Only facts you are sure of.'],
  ['product', 'Product animation', 'A made-up product comes alive and shows its one use. No claims about real products.'],
  ['minidocx', 'Nature mini-doc', 'A calm true look at one animal or place.', { music: 'dark' }],
])
