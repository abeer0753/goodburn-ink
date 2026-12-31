import { useState } from 'react'
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react'
import CardDeckCarousel, { type Slide } from '../ui/card-deck-carousel'
import './swipe-preview.css'

const samples: Slide[] = [
  { title: 'A month of rent', category: 'Housing', palette: 'dusk', seed: 14, amountUSD: 480, fundedUSD: 320 },
  { title: 'Books for the semester', category: 'Education', palette: 'alpine', seed: 52, amountUSD: 120, fundedUSD: 45 },
  { title: 'A week of groceries', category: 'Groceries', palette: 'dawn', seed: 3, amountUSD: 85, fundedUSD: 60 },
  { title: 'Getting to work', category: 'Transport', palette: 'mist', seed: 22, amountUSD: 90, fundedUSD: 35 },
]

// Development only. No Bill objects, wallet actions, or payment callbacks.
export function SwipePreview() {
  const [feedback, setFeedback] = useState('Swipe left to skip or right to give.')
  return (
    <section className="swipe-preview">
      <h1>Discover</h1>
      <p>Sample requests · Payments off</p>
      <CardDeckCarousel
        slides={samples} autoplay={0} scatter={4}
        height="clamp(360px, 61svh, 550px)" cardWidth="min(87vw, 362px)"
        aspect="3 / 4" background="transparent" ink="var(--ink)"
        ariaLabel="Sample bill requests"
        onSwipe={(direction, slide) => setFeedback(direction === 'right'
          ? 'You chose “' + slide.title + '”. No funds sent.'
          : 'Skipped “' + slide.title + '”.')}
        renderCardOverlay={(slide, index) => {
          const goal = slide.amountUSD ?? 1
          const raised = slide.fundedUSD ?? 0
          return <div className="cd-overlay sample-face">
            <div><span>{slide.category}</span><span>0{index + 1} / 04</span></div>
            <section>
              <h2>{slide.title}</h2>
              <div><b>{goal - raised} USDC left</b><span>{Math.round(100 * raised / goal)}% funded</span></div>
              <div className="sample-progress"><i style={{ width: (100 * raised / goal) + '%' }} /></div>
            </section>
          </div>
        }}
        renderActions={(_, controls) => (
          <div className="sample-actions">
            <button onClick={controls.throwLeft}><ArrowLeft size={17} /> Skip</button>
            <button aria-label="Previous request" onClick={() => { controls.pullBack(); setFeedback('Previous request') }}><RotateCcw size={17} /></button>
            <button onClick={controls.throwRight}>Give <ArrowRight size={17} /></button>
          </div>
        )}
      />
      <p role="status">{feedback}</p>
    </section>
  )
}
