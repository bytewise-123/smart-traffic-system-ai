// ===================================================================
// ==================== SMART SYSTEM LOGIC (NEW) =====================
// ===================================================================

// !! DANGER !! For local-only personal projects. Do not post this online.
// Your API key is visible here and can be stolen if you host this on the web.
const GEMINI_API_KEY = 'AIzaSyAzc1Edu1h2UV4v35TPpyohC0GhG4Yt7DY';
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro-vision:generateContent?key=${GEMINI_API_KEY}`;

let currentTestCase = 1;
const TOTAL_TEST_CASES = 5;
let allResults = []; // This will act as your "spreadsheet" in memory
let isSmartSystemRunning = true; // Flag to control which system is active

// --- Main Event Handlers and Setup ---
document.addEventListener('DOMContentLoaded', () => {
    // Set all lights to red initially
    for (let i = 1; i <= 16; i++) {
        updateLightDisplay(i, 'RED');
    }
    
    // Dynamically create and inject the control panel
    createControlPanel();

    // Attach listeners to the newly created buttons
    document.getElementById('runButton').addEventListener('click', handleRunAnalysis);
    document.getElementById('downloadButton').addEventListener('click', downloadCSV);
});

/**
 * Dynamically creates the control panel and injects it into the body.
 * This avoids changing the original HTML file.
 */
function createControlPanel() {
    const panel = document.createElement('div');
    panel.id = 'dynamic-control-panel';
    panel.style.cssText = `
        position: absolute;
        right: 20px;
        top: 50%;
        transform: translateY(-50%);
        width: 280px;
        padding: 20px;
        background-color: #333;
        color: white;
        border-radius: 10px;
        box-shadow: 0 4px 10px rgba(0,0,0,0.5);
        text-align: center;
        font-family: Arial, sans-serif;
    `;

    panel.innerHTML = `
        <h2 id="status-heading" style="margin-top: 0;">Ready for Test Case 1</h2>
        <p>Select all 16 images for the current test case:</p>
        <input type="file" id="imageUploader" multiple accept="image/jpeg" style="margin-bottom: 15px;">
        <button id="runButton" style="width: 100%; padding: 12px; font-size: 16px; cursor: pointer; border: none; border-radius: 5px; background-color: #4CAF50; color: white;">Run Smart Analysis</button>
        <button id="downloadButton" style="width: 100%; padding: 12px; font-size: 16px; cursor: pointer; border: none; border-radius: 5px; background-color: #008CBA; color: white; margin-top: 10px; display: none;">Download Results as CSV</button>
        
        <div id="ev-alert" style="margin-top: 20px; padding: 15px; border-radius: 5px; background-color: #4d0000; border: 2px solid #f00; display: none;">
            <h3 style="margin: 0 0 10px 0;">EMERGENCY VEHICLE!</h3>
            <p id="ev-details" style="margin: 0;"></p>
        </div>
    `;

    document.body.appendChild(panel);
}


async function handleRunAnalysis() {
    if (!isSmartSystemRunning) {
        alert("Smart analysis complete. System is now in standard timed mode.");
        return;
    }

    const runButton = document.getElementById('runButton');
    const statusHeading = document.getElementById('status-heading');
    const fileInput = document.getElementById('imageUploader');

    if (fileInput.files.length < 16) {
        alert(`Please select all 16 image files for Test Case ${currentTestCase}!`);
        return;
    }

    runButton.disabled = true;
    runButton.style.backgroundColor = '#555';
    statusHeading.innerText = `Analyzing Test Case ${currentTestCase}...`;

    // Sort files numerically to ensure correct order (e.g., 1.jpg, 2.jpg, ... 10.jpg)
    const imageFiles = Array.from(fileInput.files).sort((a, b) => {
        const aNum = parseInt(a.name.match(/\d+/)[0], 10);
        const bNum = parseInt(b.name.match(/\d+/)[0], 10);
        return aNum - bNum;
    });

    const base64ImagePromises = imageFiles.map(file => toBase64(file));
    const base64Images = await Promise.all(base64ImagePromises);

    let densityData = {};
    let evInfo = null;

    for (let i = 0; i < base64Images.length; i++) {
        const lightId = i + 1;
        const analysis = await analyzeImageWithGemini(base64Images[i]);
        densityData[lightId] = analysis;
        
        // Add density text next to each light
        updateDensityDisplay(lightId, analysis.vehicle_count);

        if (analysis.emergency_vehicle !== 'none' && !evInfo) {
            evInfo = { locationLight: lightId, type: analysis.emergency_vehicle };
        }
    }

    let lightStates = {};
    if (evInfo) {
        lightStates = handleEmergencyVehicle(evInfo, densityData);
        densityData['emergency_vehicle_detected'] = `${evInfo.type} at Light ${evInfo.locationLight}`;
    } else {
        document.getElementById('ev-alert').style.display = 'none';
        lightStates = determineNormalLightStates(densityData);
    }
    
    for(let i = 1; i <= 16; i++) {
        updateLightDisplay(i, lightStates[i] || 'RED');
    }

    allResults.push({ test_case: currentTestCase, ...densityData });
    
    if (currentTestCase >= TOTAL_TEST_CASES) {
        statusHeading.innerText = "Analysis Complete!";
        runButton.innerText = "Finished";
        isSmartSystemRunning = false;
        document.getElementById('downloadButton').style.display = 'block';
        setTimeout(() => {
            statusHeading.innerText = "Reverting to Timed Mode";
            revertToNormalSequence();
        }, 3000);
    } else {
        currentTestCase++;
        statusHeading.innerText = `Ready for Test Case ${currentTestCase}`;
        runButton.disabled = false;
        runButton.style.backgroundColor = '#4CAF50';
    }
}

// --- Smart System Helper Functions ---

function determineNormalLightStates(densities) {
    const states = {};
    const junctions = {
        'A': { ns: [1, 6], ew: [2, 5] }, 'B': { ns: [3, 8], ew: [4, 7] },
        'C': { ns: [9, 14], ew: [10, 13] }, 'D': { ns: [11, 16], ew: [12, 15] },
    };

    for(const j in junctions) {
        const ns_density = junctions[j].ns.reduce((sum, id) => sum + densities[id].vehicle_count, 0);
        const ew_density = junctions[j].ew.reduce((sum, id) => sum + densities[id].vehicle_count, 0);

        if (ns_density >= ew_density) {
            junctions[j].ns.forEach(id => states[id] = 'GREEN');
            junctions[j].ew.forEach(id => states[id] = 'RED');
        } else {
            junctions[j].ns.forEach(id => states[id] = 'RED');
            junctions[j].ew.forEach(id => states[id] = 'GREEN');
        }
    }
    return states;
}

function handleEmergencyVehicle(ev, densities) {
    const states = {};
    for (let i = 1; i <= 16; i++) states[i] = 'RED';

    const destinationName = (ev.type === 'ambulance') ? 'Hospital (Junction D)' : 'Fire Station (Junction B)';
    
    // Simplified pathfinding for demo. A real system would use a graph algorithm.
    const paths = {
         // From Junction A
        '1': [1, 9], '2': [2, 4], '5': [5, 7], '6': [6, 14],
        // From Junction B
        '3': [3, 11], '4': [4, 2], '7': [7, 5], '8': [8, 16],
        // From Junction C
        '9': [9, 1], '10': [10, 12], '13': [13, 15], '14': [14, 6],
        // From Junction D
        '11': [11, 3], '12': [12, 10], '15': [15, 13], '16': [16, 8]
    };
    
    const greenPath = paths[ev.locationLight] || [];
    greenPath.forEach(id => states[id] = 'GREEN');

    const alertBox = document.getElementById('ev-alert');
    document.getElementById('ev-details').innerText =
        `Type: ${ev.type}\nDetected at: Light ${ev.locationLight}\nRoute cleared for ${destinationName}!`;
    alertBox.style.display = 'block';

    return states;
}

async function analyzeImageWithGemini(base64Image) {
    const prompt = "Analyze this image of a street. Respond ONLY with a valid JSON object with two keys: 'vehicle_count' (integer for cars/trucks/buses) and 'emergency_vehicle' (string: 'none', 'ambulance', or 'fire_truck').";
    const body = { "contents": [{"parts": [{ "text": prompt }, { "inline_data": { "mime_type": "image/jpeg", "data": base64Image } }]}] };

    try {
        const response = await fetch(GEMINI_API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await response.json();
        const jsonString = data.candidates[0].content.parts[0].text;
        return JSON.parse(jsonString);
    } catch (error) {
        console.error("Error calling Gemini API:", error);
        alert("Failed to analyze image. Check console for details. Your API key might be invalid or your quota has been exceeded.");
        return { vehicle_count: -1, emergency_vehicle: 'none' };
    }
}

function toBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = error => reject(error);
    });
}

function updateDensityDisplay(lightNumber, density) {
    let densitySpan = document.getElementById(`density-span-${lightNumber}`);
    if (!densitySpan) {
        densitySpan = document.createElement('span');
        densitySpan.id = `density-span-${lightNumber}`;
        densitySpan.style.cssText = `
            position: absolute;
            bottom: -20px;
            left: 50%;
            transform: translateX(-50%);
            color: black;
            font-size: 14px;
            font-weight: bold;
            background: rgba(255, 255, 255, 0.7);
            padding: 1px 4px;
            border-radius: 3px;
        `;
        document.getElementById(`light-${lightNumber}`).appendChild(densitySpan);
    }
    densitySpan.innerText = `D: ${density}`;
}

function downloadCSV() {
    let csvContent = "data:text/csv;charset=utf-8,";
    const headers = ['test_case', ...Object.keys(allResults[0]).filter(k => k !== 'test_case' && !k.includes('vehicle_detected')).map(k => `light_${k}_density`), 'ev_detected_at'];
    csvContent += headers.join(",") + "\r\n";

    allResults.forEach(row => {
        let rowArray = [row.test_case];
        for(let i=1; i<=16; i++) {
            rowArray.push(row[i] ? row[i].vehicle_count : 'N/A');
        }
        rowArray.push(row.emergency_vehicle_detected || 'none');
        csvContent += rowArray.join(",") + "\r\n";
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "traffic_simulation_results.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function revertToNormalSequence() {
    console.log("Reverting to standard timed traffic sequence...");
    const trafficController = new TrafficSequenceController(PHASES, updateLightDisplay);
    trafficController.start();
}


// ===================================================================
// ================= ORIGINAL TIMED SYSTEM (UNCHANGED) ===============
// ===================================================================

class TrafficSequenceController {
    constructor(phases, updateUICallback) {
        this.phases = phases;
        this.updateUI = updateUICallback;
        this.currentPhaseIndex = 0;
        this.timeoutId = null;
        this.yellowDuration = 2000;
    }

    start() {
        console.log("Starting timed traffic sequence...");
        this.stop();
        this._runNextPhase();
    }

    stop() {
        clearTimeout(this.timeoutId);
        this.timeoutId = null;
    }

    _runNextPhase() {
        const prevPhase = this.phases[(this.currentPhaseIndex + this.phases.length - 1) % this.phases.length];
        for (const lightId of prevPhase.activeLights) {
            this.updateUI(lightId, 'YELLOW');
        }

        this.timeoutId = setTimeout(() => {
            for (const lightId of prevPhase.activeLights) {
                this.updateUI(lightId, 'RED');
            }
            const currentPhase = this.phases[this.currentPhaseIndex];
            for (const lightId of currentPhase.activeLights) {
                this.updateUI(lightId, 'GREEN');
            }
            this.timeoutId = setTimeout(() => {
                this._runNextPhase();
            }, currentPhase.duration);
            this.currentPhaseIndex = (this.currentPhaseIndex + 1) % this.phases.length;
        }, this.yellowDuration);
    }
}

function updateLightDisplay(lightNumber, state) {
    const lightElement = document.getElementById(`light-${lightNumber}`);
    if (!lightElement) return;

    lightElement.querySelector('.green').classList.remove('on');
    lightElement.querySelector('.yellow').classList.remove('on');
    lightElement.querySelector('.red').classList.remove('on');

    if (state === 'GREEN') {
        lightElement.querySelector('.green').classList.add('on');
    } else if (state === 'YELLOW') {
        lightElement.querySelector('.yellow').classList.add('on');
    } else if (state === 'RED') {
        lightElement.querySelector('.red').classList.add('on');
    }
}

const PHASES = [
    { name: "Eastbound Wave 1", duration: 6000, activeLights: [7, 15] },
    { name: "Eastbound Wave 2", duration: 6000, activeLights: [5, 13] },
    { name: "Southbound Wave 1", duration: 6000, activeLights: [9, 11] },
    { name: "Southbound Wave 2", duration: 6000, activeLights: [1, 3] },
];