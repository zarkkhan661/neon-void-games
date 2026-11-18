# Neon Void Games

Five addictive **3D browser games** built with [Three.js](https://threejs.org/).

No install. No build step. Just open and play.

**Play online:** [https://zarking11.github.io/neon-void-games/](https://zarking11.github.io/neon-void-games/)

---

## Project Structure

```
neon-void-games/
├── index.html              ← Launcher page
├── void-roll.html
├── aether-climb.html
├── pulse-tunnel.html
├── canyon-keeper.html
├── sunny-dash.html
├── js/
│   ├── void-roll.js
│   ├── aether-climb.js
│   ├── pulse-tunnel.js
│   ├── canyon-keeper.js
│   └── sunny-dash.js
└── README.md
```

---

## Games

### Neon Series

| Game | Description | File |
|------|-------------|------|
| **VOID ROLL** | Neon path runner with jumping, orbs & combos | `void-roll.html` |
| **AETHER CLIMB** | Vertical platform climber with moving platforms | `aether-climb.html` |
| **PULSE TUNNEL** | High-speed tunnel flyer with rings & barriers | `pulse-tunnel.html` |

### SunnyBite Series

| Game | Description | File |
|------|-------------|------|
| **CANYON KEEPER** | Catch matching colored fruits in the right pouches | `canyon-keeper.html` |
| **SUNNY DASH** | Canyon runner – collect fruits, dodge rocks | `sunny-dash.html` |

---

## Controls

### VOID ROLL
- Mouse / Touch drag → steer  
- A / D or ← → → move  
- Space / W / ↑ or Tap → jump  
- Enter / Space → start / restart  

### AETHER CLIMB
- A / D or ← → or drag → move  
- Space / W / ↑ or Tap → jump  

### PULSE TUNNEL
- Mouse / Touch position → steer the ship  
- Click / Space / Enter → start / restart  

### CANYON KEEPER
- ← → or drag → move the pouches  
- Catch fruits that match the pouch color  

### SUNNY DASH
- ← → or drag → steer  
- Collect fruits • Avoid rocks  

---

## Features
- Clean separation of HTML + JavaScript (better GitHub language stats)
- High-DPI / retina rendering
- Procedural generation + rising difficulty
- Local high-score saving
- Mobile-friendly touch controls
- Easy to edit in VS Code

---

## How to run locally

```bash
# Just open index.html in a browser
# Or serve the folder:
python -m http.server 8080
```

Then visit `http://localhost:8080`

---

## Tech
- Three.js r160
- Vanilla JavaScript
- WebGL

Made for fun. Feel free to fork, remix, and create your own games.
