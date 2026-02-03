# AI Motion Tracker & Virtual Blackboard
https://rishabhkr1.github.io/Air-drawing-Motion-tracker/
A high-performance, real-time web application that uses MediaPipe AI to track hand gestures, body motion, and objects. It features a unique "Virtual Blackboard" where you can draw in the air and use your palm as a physical eraser.

## ✨ Features

- **🎨 Virtual Blackboard**: Draw in the air using your index finger and erase naturally using your open palm.
- **✌️ Gesture Recognition**: Detects static hand poses including Hello, Fist, Pointing, and Victory.
- **🏃 Motion Tracking**: Real-time body pose estimation with a live movement activity report.
- **🔍 Object Detection**: Identifies common objects (phones, bottles, etc.) with bounding boxes and labels.
- **📐 Corrected Mirroring**: Intuitively mapped coordinates so your physical left matches your screen left.
- **💎 Premium UI**: Glassmorphic controls, dark mode aesthetics, and real-time FPS monitoring.

## 🛠️ Technology Stack

- **Core**: TypeScript, HTML5, CSS3
- **AI Engine**: MediaPipe Tasks Vision (`HandLandmarker`, `PoseLandmarker`, `ObjectDetector`)
- **Build Tool**: Vite
- **Rendering**: Canvas API (Mirrored output and drawing layers)

## 🚀 Getting Started

1.  **Clone the repository**
2.  **Install dependencies**:
    ```bash
    npm install
    ```
3.  **Run in development mode**:
    ```bash
    npm run dev
    ```
4.  **Allow Camera Access**: Ensure your browser has permission to use the webcam.

## 🎮 How to Use

- **Hands Mode**: Move the virtual cursor by pointing your index finger. Pinch to select.
- **Draw Mode**: Scribble on the screen with your index finger. Open your palm to wipe away ink.
- **Motion Mode**: View your skeletal tracking and check the "Activity Report" for movement insights.
- **Objects Mode**: Point your camera at items to see them identified in real-time.

---
**Summary**: An interactive AI-powered motion tracker and air-drawing application with gesture-based controls and real-time activity reporting.
