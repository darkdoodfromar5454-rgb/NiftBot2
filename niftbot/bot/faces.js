// The owner's face pack. Put the PNG files in bot/assets/faces (not committed) and expressions use them.
import fs from 'node:fs'
import path from 'node:path'

const DIR = () => process.env.FACES_DIR || path.join(import.meta.dirname, 'assets', 'faces')
export const PICK = { neutral: 'Friendly Smile', happy: 'Winning Smile', laughing: 'Laughing Fun Face', sad: 'Sad', angry: 'Grr!', shock: 'Shocked', surprised: 'Surprise', scared: 'Uh Oh', smug: 'Smug' }

export function faces() {
  const out = {}
  for (const [mood, name] of Object.entries(PICK)) {
    const file = path.join(DIR(), `${name}.png`)
    if (fs.existsSync(file)) out[mood] = `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`
  }
  return out
}
