import './style.css'
import { VisionManager } from './visionProcessors'

const video = document.getElementById('webcam') as HTMLVideoElement;
const canvas = document.getElementById('output_canvas') as HTMLCanvasElement;
const loader = document.getElementById('loader') as HTMLElement;
const statusText = document.getElementById('status-text') as HTMLElement;
const fpsText = document.getElementById('fps-text') as HTMLElement;

const btnHands = document.getElementById('toggleHands') as HTMLButtonElement;
const btnDraw = document.getElementById('toggleDraw') as HTMLButtonElement;
const btnPose = document.getElementById('togglePose') as HTMLButtonElement;
const btnObjects = document.getElementById('toggleObjects') as HTMLButtonElement;
const btnClear = document.getElementById('btnClear') as HTMLButtonElement;

const modes = {
    hands: true,
    draw: false,
    pose: false,
    objects: false
};

const visionManager = new VisionManager();
const drawCanvas = document.getElementById('drawing_canvas') as HTMLCanvasElement;
const drawCtx = drawCanvas.getContext('2d')!;
const virtualCursor = document.getElementById('virtual-cursor') as HTMLElement;
const gestureBanner = document.getElementById('gesture-banner') as HTMLElement;
const objectList = document.getElementById('object-list') as HTMLElement;
const objectPanel = document.getElementById('object-panel') as HTMLElement;
const reportPanel = document.getElementById('report-panel') as HTMLElement;
const drawPanel = document.getElementById('draw-panel') as HTMLElement;
const motionReport = document.getElementById('motion-report') as HTMLElement;

let lastTime = 0;
let frameCount = 0;
let fps = 0;
let reportLogs: { time: string; activity: string }[] = [];
let lastDrawPoint: { x: number, y: number } | null = null;

async function setupWebcam() {
    const constraints = { video: { width: 1280, height: 720 } };
    try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        video.srcObject = stream;
        return new Promise((resolve) => {
            video.onloadedmetadata = () => resolve(video);
        });
    } catch (err) {
        console.error("Error accessing webcam: ", err);
        statusText.innerText = "Camera Error";
        throw err;
    }
}

function resizeDrawCanvas() {
    drawCanvas.width = video.videoWidth;
    drawCanvas.height = video.videoHeight;
}

async function init() {
    console.log("App: Starting initialization...");
    try {
        statusText.innerText = "Accessing Camera...";
        await setupWebcam();
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        resizeDrawCanvas();

        statusText.innerText = "Loading AI Models...";
        await visionManager.initialize(canvas);

        loader.style.opacity = '0';
        setTimeout(() => {
            loader.style.display = 'none';
        }, 500);

        statusText.innerText = "Tracking Active";
        renderLoop();
    } catch (err) {
        console.error("App: Initialization failed", err);
        statusText.innerText = "Init Failed";
        const errorMsg = document.createElement('p');
        errorMsg.style.color = '#ff4b4b';
        errorMsg.innerText = (err as Error).message;
        loader.appendChild(errorMsg);
    }
}

function renderLoop() {
    const now = performance.now();
    frameCount++;

    if (now - lastTime >= 1000) {
        fps = frameCount;
        frameCount = 0;
        lastTime = now;
        fpsText.innerText = fps.toString();
    }

    const { handAction, detectedObjects, activityScore } = visionManager.processFrame(video, canvas, {
        ...modes,
        hands: modes.hands || modes.draw
    }) as any;

    // 1. Blackboard Logic (Immediate Drawing/Erasing)
    if (modes.draw && handAction.pointer) {
        const x = handAction.pointer.x * drawCanvas.width;
        const y = handAction.pointer.y * drawCanvas.height;
        const isEraser = handAction.gesture === "Palm";

        if (lastDrawPoint) {
            drawCtx.beginPath();
            drawCtx.moveTo(lastDrawPoint.x, lastDrawPoint.y);
            drawCtx.lineTo(x, y);

            if (isEraser) {
                drawCtx.globalCompositeOperation = 'destination-out';
                drawCtx.lineWidth = 80; // Larger eraser
                drawCtx.shadowBlur = 0;
            } else {
                drawCtx.globalCompositeOperation = 'source-over';
                drawCtx.strokeStyle = '#00f2fe';
                drawCtx.lineWidth = 10;
                drawCtx.lineCap = 'round';
                drawCtx.shadowBlur = 15;
                drawCtx.shadowColor = '#00f2fe';
            }
            drawCtx.stroke();
        }
        lastDrawPoint = { x, y };
        gestureBanner.innerText = isEraser ? "Eraser Mode 🧼" : "Freehand Drawing...";
        gestureBanner.classList.add('visible');
    } else {
        lastDrawPoint = null;
    }

    // 2. Gesture Banner & Cursor
    if (modes.hands && handAction.pointer) {
        virtualCursor.style.opacity = '1';
        const x = handAction.pointer.x * canvas.clientWidth;
        const y = handAction.pointer.y * canvas.clientHeight;
        virtualCursor.style.left = `${x}px`;
        virtualCursor.style.top = `${y}px`;
        virtualCursor.classList.toggle('active', handAction.isPinching);

        const isEraserState = modes.draw && handAction.gesture === "Palm";
        virtualCursor.classList.toggle('eraser-active', isEraserState);

        if (handAction.gesture) {
            gestureBanner.innerText = handAction.gesture === "Palm" ? "Wiping Board..." : handAction.gesture;
            gestureBanner.classList.add('visible', 'active');
        } else {
            gestureBanner.classList.remove('active');
        }
    } else {
        virtualCursor.style.opacity = '0';
        virtualCursor.classList.remove('eraser-active');
        if (!modes.pose && !modes.draw) gestureBanner.classList.remove('visible');
    }

    // 3. Motion Reporting
    if (modes.pose) {
        gestureBanner.innerText = "Reporting Motion...";
        gestureBanner.classList.add('visible');
        if (frameCount % 60 === 0 && activityScore > 10) {
            addReportLog(activityScore > 20 ? "High Movement" : "Moderate Activity");
        }
    }

    if (modes.objects) updateObjectList(detectedObjects);

    requestAnimationFrame(renderLoop);
}

function addReportLog(type: string) {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    reportLogs.unshift({ time, activity: type });
    if (reportLogs.length > 5) reportLogs.pop();
    motionReport.innerHTML = reportLogs.map(log => `
        <div class="report-item"><span>[${log.time}]</span> ${log.activity}</div>
    `).join('');
}

function updateObjectList(objects: { name: string; score: number }[]) {
    if (objects.length === 0) {
        objectList.innerHTML = '<p class="empty-msg">Searching for objects...</p>';
        return;
    }
    const newContent = objects.map(obj => `
        <div class="object-item"><span class="name">${obj.name}</span><span class="score">${obj.score}%</span></div>
    `).join('');
    if (objectList.innerHTML !== newContent) objectList.innerHTML = newContent;
}

function setMode(mode: 'hands' | 'draw' | 'pose' | 'objects') {
    modes.hands = mode === 'hands';
    modes.draw = mode === 'draw';
    modes.pose = mode === 'pose';
    modes.objects = mode === 'objects';

    btnHands.classList.toggle('active', modes.hands);
    btnDraw.classList.toggle('active', modes.draw);
    btnPose.classList.toggle('active', modes.pose);
    btnObjects.classList.toggle('active', modes.objects);

    objectPanel.style.display = modes.objects ? 'block' : 'none';
    reportPanel.style.display = modes.pose ? 'block' : 'none';
    drawPanel.style.display = modes.draw ? 'block' : 'none';

    gestureBanner.classList.remove('visible', 'active');
    if (modes.draw) resizeDrawCanvas();
}

btnHands.onclick = () => setMode('hands');
btnDraw.onclick = () => setMode('draw');
btnPose.onclick = () => setMode('pose');
btnObjects.onclick = () => setMode('objects');
btnClear.onclick = () => drawCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);

init();
window.addEventListener('resize', resizeDrawCanvas);
