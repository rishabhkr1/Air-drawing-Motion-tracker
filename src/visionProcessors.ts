import {
    HandLandmarker,
    PoseLandmarker,
    ObjectDetector,
    FilesetResolver,
    DrawingUtils
} from "@mediapipe/tasks-vision";

export class VisionManager {
    private handLandmarker: HandLandmarker | null = null;
    private poseLandmarker: PoseLandmarker | null = null;
    private objectDetector: ObjectDetector | null = null;
    private drawingUtils: DrawingUtils | null = null;
    private gestureHistory: { x: number, y: number }[] = [];
    private maxHistory = 50;

    async initialize(canvasElement: HTMLCanvasElement) {
        console.log("VisionManager: Starting initialization...");
        const ctx = canvasElement.getContext("2d");
        if (!ctx) {
            throw new Error("Could not get canvas context");
        }
        this.drawingUtils = new DrawingUtils(ctx);

        console.log("VisionManager: Loading FilesetResolver...");
        const vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/wasm"
        );
        console.log("VisionManager: FilesetResolver loaded.");

        console.log("VisionManager: Loading models in parallel...");

        const handPromise = HandLandmarker.createFromOptions(vision, {
            baseOptions: {
                modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
                delegate: "GPU"
            },
            runningMode: "VIDEO",
            numHands: 2
        }).then(instance => {
            console.log("VisionManager: HandLandmarker loaded.");
            this.handLandmarker = instance;
        }).catch(err => {
            console.error("VisionManager: HandLandmarker failed to load", err);
        });

        const posePromise = PoseLandmarker.createFromOptions(vision, {
            baseOptions: {
                modelAssetPath: `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`,
                delegate: "GPU"
            },
            runningMode: "VIDEO"
        }).then(instance => {
            console.log("VisionManager: PoseLandmarker loaded.");
            this.poseLandmarker = instance;
        }).catch(err => {
            console.error("VisionManager: PoseLandmarker failed to load", err);
        });

        const objectPromise = ObjectDetector.createFromOptions(vision, {
            baseOptions: {
                modelAssetPath: `https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite`,
                delegate: "GPU"
            },
            runningMode: "VIDEO",
            scoreThreshold: 0.5
        }).then(instance => {
            console.log("VisionManager: ObjectDetector loaded.");
            this.objectDetector = instance;
        }).catch(err => {
            console.error("VisionManager: ObjectDetector failed to load", err);
            // We throw here because this is the specific 404 the user mentioned
            throw new Error(`Failed to load Object Detector: ${err.message}`);
        });

        await Promise.all([handPromise, posePromise, objectPromise]);

        if (!this.handLandmarker && !this.poseLandmarker && !this.objectDetector) {
            throw new Error("Failed to load any AI models. Please check your internet connection.");
        }

        console.log("VisionManager: Initialization sequence complete.");
    }

    processFrame(
        video: HTMLVideoElement,
        canvas: HTMLCanvasElement,
        modes: { hands: boolean; pose: boolean; objects: boolean }
    ) {
        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const startTimeMs = performance.now();

        let handAction = {
            pointer: null as { x: number, y: number } | null,
            isPinching: false,
            gesture: ""
        };
        let detectedObjects: { name: string; score: number }[] = [];
        let activityScore = 0;

        if (modes.hands && this.handLandmarker) {
            const results = this.handLandmarker.detectForVideo(video, startTimeMs);
            if (results.landmarks && results.landmarks.length > 0) {
                const landmarks = results.landmarks[0]; // Process primary hand
                this.drawingUtils?.drawConnectors(landmarks, HandLandmarker.HAND_CONNECTIONS, {
                    color: "#00f2fe",
                    lineWidth: 5
                });
                this.drawingUtils?.drawLandmarks(landmarks, {
                    color: "#4facfe",
                    lineWidth: 2
                });

                const indexTip = landmarks[8];
                const thumbTip = landmarks[4];
                handAction.pointer = { x: indexTip.x, y: indexTip.y };

                // 1. Static Gesture Recognition
                handAction.gesture = this.identifyPose(landmarks);

                // 2. Pinch detection
                const pinchDist = Math.sqrt(
                    Math.pow(indexTip.x - thumbTip.x, 2) + Math.pow(indexTip.y - thumbTip.y, 2)
                );
                if (pinchDist < 0.05) handAction.isPinching = true;

                // 3. Dynamic Shape Recognition (Circle)
                this.gestureHistory.push({ x: indexTip.x, y: indexTip.y });
                if (this.gestureHistory.length > this.maxHistory) this.gestureHistory.shift();

                const shape = this.identifyShape();
                if (shape) handAction.gesture = shape;
            } else {
                this.gestureHistory = [];
            }
        }

        if (modes.pose && this.poseLandmarker) {
            const results = this.poseLandmarker.detectForVideo(video, startTimeMs);
            if (results.landmarks && results.landmarks.length > 0) {
                const landmarks = results.landmarks[0];
                this.drawingUtils?.drawConnectors(landmarks, PoseLandmarker.POSE_CONNECTIONS, {
                    color: "#ff0080",
                    lineWidth: 4
                });
                this.drawingUtils?.drawLandmarks(landmarks, {
                    color: "#ff8c00",
                    lineWidth: 2
                });
                // Simple activity score
                activityScore = landmarks.reduce((acc, l) => acc + Math.abs(l.visibility || 0), 0);
            }
        }

        if (modes.objects && this.objectDetector) {
            const results = this.objectDetector.detectForVideo(video, startTimeMs);
            if (results.detections) {
                for (const detection of results.detections) {
                    const { originX, originY, width, height } = detection.boundingBox!;
                    ctx.strokeStyle = "#00ff00";
                    ctx.lineWidth = 3;
                    ctx.strokeRect(originX, originY, width, height);
                    const label = detection.categories[0].categoryName;
                    const score = Math.round(detection.categories[0].score * 100);
                    ctx.fillStyle = "#00ff00";
                    ctx.font = "16px Outfit";
                    ctx.fillText(`${label} ${score}%`, originX, originY > 20 ? originY - 10 : 20);
                    detectedObjects.push({ name: label, score });
                }
            }
        }

        return { handAction, detectedObjects, activityScore };
    }

    private identifyPose(lm: any[]): string {
        const isIndexUp = lm[8].y < lm[6].y;
        const isMiddleUp = lm[12].y < lm[10].y;
        const isRingUp = lm[16].y < lm[14].y;
        const isPinkyUp = lm[20].y < lm[18].y;
        const isThumbUp = lm[4].y < lm[3].y;

        if (isIndexUp && isMiddleUp && isRingUp && isPinkyUp && isThumbUp) return "Palm";
        if (isIndexUp && isMiddleUp && !isRingUp && !isPinkyUp) return "Victory ✌️";
        if (!isIndexUp && !isMiddleUp && !isRingUp && !isPinkyUp) return "Fist ✊";
        if (isIndexUp && !isMiddleUp && !isRingUp && !isPinkyUp) return "Pointing 👆";
        return "";
    }

    private identifyShape(): string {
        if (this.gestureHistory.length < 30) return "";
        const xs = this.gestureHistory.map(p => p.x);
        const ys = this.gestureHistory.map(p => p.y);
        const centerX = xs.reduce((a, b) => a + b) / xs.length;
        const centerY = ys.reduce((a, b) => a + b) / ys.length;

        const radius = Math.sqrt(Math.pow(xs[0] - centerX, 2) + Math.pow(ys[0] - centerY, 2));
        let isCircle = true;
        for (const p of this.gestureHistory) {
            const d = Math.sqrt(Math.pow(p.x - centerX, 2) + Math.pow(p.y - centerY, 2));
            if (Math.abs(d - radius) > 0.05) { isCircle = false; break; }
        }
        if (isCircle && radius > 0.1) return "Circle ⭕";
        return "";
    }
}
