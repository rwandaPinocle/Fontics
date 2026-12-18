export default function Footer() {
  return (
    <footer className="band">
      <div className="wrap">
        <h2>How it works</h2>
        <p>
          Training data comes from the <a href="https://github.com/cmusphinx/cmudict">CMU Pronouncing Dictionary</a>{' '}
          (American English, BSD licence). It's filtered to words with a{' '}
          <a href="https://github.com/rspeer/wordfreq">wordfreq</a> Zipf frequency of 2.3 or higher, which drops most
          rare names. Stress marks are removed, but unstressed AH is kept as schwa /ə/.
        </p>
        <p>
          Each spelling was aligned to its sounds using many-to-many expectation-maximization. Graphemes are up to 4
          letters per sound, and a few letters such as <i>x</i> can stand for two sounds. A trigram language model with
          interpolated absolute discounting then learned from the aligned grapheme:sound pairs. This is the
          joint-sequence approach of Galescu &amp; Allen (2001) and Bisani &amp; Ney (2008), run in the sound-to-spelling
          direction, as in Phonetisaurus (Novak et al., 2016).
        </p>
        <p>
          Spellings come from a beam search. Different alignments that produce the same spelling have their
          probabilities added together. Percentages are shares among the spellings found. Silent letters attach to a
          neighbour, so the magic <i>e</i> in <i>make</i> shows up as <i>ke</i> = /k/.
        </p>
      </div>
    </footer>
  );
}
