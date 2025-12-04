import React, { useState, useRef, useEffect } from 'react';
import { Camera, Printer, RefreshCcw, Clock, Upload, CheckCircle, Loader, Trash2, Image as ImageIcon } from 'lucide-react';

// --- KONFIGURASI ---
const STRIP_WIDTH = 600;
const STRIP_HEIGHT = 1500;
const TIMERS = [3, 5, 10];
const API_URL = 'http://localhost:5000'; // Alamat Backend Node.js

const PhotoBoothApp = () => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  // --- STATE ---
  const [stream, setStream] = useState(null);
  const [error, setError] = useState('');
  
  // Workflow State
  const [photos, setPhotos] = useState([null, null, null]); 
  const [currentStep, setCurrentStep] = useState(0); 
  const [isSessionActive, setIsSessionActive] = useState(false); 
  const [isPrinting, setIsPrinting] = useState(false);
  
  // UI State
  const [countdown, setCountdown] = useState(null);
  const [selectedTimer, setSelectedTimer] = useState(3);
  const [flash, setFlash] = useState(false);
  
  // Template State
  const [templates, setTemplates] = useState([]); // List template yang tersimpan
  const [selectedTemplate, setSelectedTemplate] = useState(null); // Template yang aktif

  // --- 1. SETUP & LOAD DATA ---

  // Load templates dari LocalStorage saat pertama kali buka
  useEffect(() => {
    const saved = localStorage.getItem('photobooth_templates');
    if (saved) {
      try {
        setTemplates(JSON.parse(saved));
      } catch (e) {
        console.error("Gagal load template", e);
      }
    }
  }, []);

  // Setup Kamera
  useEffect(() => {
    const startCamera = async () => {
      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({ 
          video: { 
            width: { ideal: 1280 }, 
            height: { ideal: 720 },
            facingMode: "user"
          } 
        });
        setStream(mediaStream);
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
        }
        setError('');
      } catch (err) {
        setError('Gagal mengakses kamera. Pastikan izin kamera diberikan.');
      }
    };

    startCamera();

    return () => {
      if (stream) stream.getTracks().forEach(track => track.stop());
    };
  }, []);

  // Pastikan video stream terpasang kembali saat re-render
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  });

  // --- 2. LOGIKA TEMPLATE MANAGER ---
  
  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const newTemplate = {
          id: Date.now(),
          name: file.name,
          data: event.target.result
        };
        
        // Simpan ke state dan LocalStorage
        const updatedTemplates = [...templates, newTemplate];
        setTemplates(updatedTemplates);
        setSelectedTemplate(newTemplate.data);
        localStorage.setItem('photobooth_templates', JSON.stringify(updatedTemplates));
      };
      reader.readAsDataURL(file);
    }
  };

  const deleteTemplate = (id) => {
    const updated = templates.filter(t => t.id !== id);
    setTemplates(updated);
    localStorage.setItem('photobooth_templates', JSON.stringify(updated));
    if (updated.length === 0) setSelectedTemplate(null);
    else if (selectedTemplate === templates.find(t => t.id === id)?.data) {
        setSelectedTemplate(updated[0].data);
    }
  };

  // --- 3. LOGIKA SESI FOTO ---

  const startSession = () => {
    setPhotos([null, null, null]);
    setCurrentStep(0);
    setIsSessionActive(true);
    startCountdown(0);
  };

  const startCountdown = (stepIndex) => {
    let count = selectedTimer;
    setCountdown(count);

    const timerInterval = setInterval(() => {
      count--;
      setCountdown(count);
      
      if (count === 0) {
        clearInterval(timerInterval);
        takePhoto(stepIndex);
        setCountdown(null);
      }
    }, 1000);
  };

  const takePhoto = (stepIndex) => {
    setFlash(true);
    setTimeout(() => setFlash(false), 200);

    const video = videoRef.current;
    if (video) {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = video.videoWidth;
        tempCanvas.height = video.videoHeight;
        const ctx = tempCanvas.getContext('2d');
        
        ctx.translate(tempCanvas.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, tempCanvas.width, tempCanvas.height);
        
        const photoData = tempCanvas.toDataURL('image/jpeg', 0.9);

        setPhotos(prev => {
            const newPhotos = [...prev];
            newPhotos[stepIndex] = photoData;
            return newPhotos;
        });
    }

    if (stepIndex < 2) {
      setTimeout(() => {
        setCurrentStep(stepIndex + 1);
        startCountdown(stepIndex + 1);
      }, 2000); 
    } else {
      setIsSessionActive(false);
      setCurrentStep(3); 
    }
  };

  const resetSession = () => {
    setPhotos([null, null, null]);
    setCurrentStep(0);
    setIsSessionActive(false);
    setIsPrinting(false);
  };

  const handlePrintAndSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setIsPrinting(true);

    canvas.width = STRIP_WIDTH;
    canvas.height = STRIP_HEIGHT;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, STRIP_WIDTH, STRIP_HEIGHT);

    const drawImagePromise = (src, x, y, w, h) => {
      return new Promise((resolve) => {
        if (!src) { resolve(); return; }
        const img = new Image();
        img.crossOrigin = "Anonymous"; 
        img.onload = () => {
          const ratio = img.width / img.height;
          const targetRatio = w / h;
          let drawW, drawH, drawX, drawY;

          if (ratio > targetRatio) {
            drawH = h;
            drawW = h * ratio;
            drawX = x - (drawW - w) / 2;
            drawY = y;
          } else {
            drawW = w;
            drawH = w / ratio;
            drawX = x;
            drawY = y - (drawH - h) / 2;
          }
          
          ctx.save();
          ctx.beginPath();
          ctx.rect(x, y, w, h);
          ctx.clip();
          ctx.drawImage(img, drawX, drawY, drawW, drawH);
          ctx.restore();
          resolve();
        };
        img.src = src;
      });
    };

    const photoW = 520;
    const photoH = 420;
    const marginX = 40;
    
    const p1 = drawImagePromise(photos[0], marginX, 60, photoW, photoH);
    const p2 = drawImagePromise(photos[1], marginX, 540, photoW, photoH);
    const p3 = drawImagePromise(photos[2], marginX, 1020, photoW, photoH);

    await Promise.all([p1, p2, p3]);

    if (selectedTemplate) {
      await new Promise((resolve) => {
        const overlay = new Image();
        overlay.onload = () => {
          ctx.drawImage(overlay, 0, 0, STRIP_WIDTH, STRIP_HEIGHT);
          resolve();
        };
        overlay.src = selectedTemplate;
      });
    }

    const finalImageData = canvas.toDataURL('image/png');

    try {
      const response = await fetch(`${API_URL}/print`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: finalImageData }),
      });

      const result = await response.json();
      if (response.ok && result.success) {
        alert("✅ Berhasil! Foto tersimpan dan dikirim ke printer.");
        resetSession(); 
      } else {
        alert("❌ Gagal print: " + (result.message || "Unknown error"));
      }
    } catch (error) {
      console.error("Print Error:", error);
      alert("⚠️ Error: Backend tidak terhubung.");
    } finally {
      setIsPrinting(false);
    }
  };

  // --- RENDER HELPERS ---

  // Logika Menentukan Konten Slot
  const renderSlotContent = (index) => {
    // 1. Jika sudah ada foto yang diambil di slot ini -> Tampilkan Foto
    if (photos[index]) {
      return <img src={photos[index]} className="w-full h-full object-cover" alt={`Slot ${index}`} />;
    }

    // 2. Tampilkan Video (Live Preview) Jika:
    //    a. Sesi aktif DAN giliran slot ini (seperti sebelumnya)
    //    b. ATAU Sesi BELUM mulai (Idle) DAN ini adalah Frame 1 (index 0) -- FITUR BARU
    const showVideoHere = (isSessionActive && currentStep === index) || (!isSessionActive && index === 0 && !photos[0]);

    if (showVideoHere) {
       return (
         <video 
            ref={videoRef}
            autoPlay 
            playsInline 
            muted
            className="w-full h-full object-cover transform scale-x-[-1]"
          />
       );
    }

    // 3. Jika tidak ada foto & tidak ada video -> Placeholder
    return (
      <div className="w-full h-full flex items-center justify-center text-gray-400 bg-gray-300">
        <span className="text-xs uppercase font-bold tracking-widest opacity-50">Frame {index + 1}</span>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white font-sans flex flex-col md:flex-row p-4 gap-6 justify-center">
      
      {/* PANEL KIRI */}
      <div className="w-full md:w-1/3 flex flex-col gap-6 order-2 md:order-1 h-[90vh] overflow-y-auto pr-2 custom-scrollbar">
        <header>
          <h1 className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-pink-500 to-purple-500">
            PHOTO PHOTO
          </h1>
          <p className="text-gray-400 text-xs mt-1">Ready to Capture</p>
        </header>

        {/* 1. Template Manager (Fitur Baru) */}
        <div className="bg-gray-800 p-4 rounded-xl border border-gray-700">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2 text-blue-400">
            <ImageIcon size={16} /> Pilih Template
          </h3>
          
          {/* List Template Tersimpan */}
          <div className="grid grid-cols-3 gap-2 mb-4 max-h-40 overflow-y-auto">
             {/* Tombol Upload (Kotak Pertama) */}
             <div 
                onClick={() => fileInputRef.current.click()}
                className="aspect-[2/5] border-2 border-dashed border-gray-600 rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-blue-500 hover:bg-gray-700 transition"
             >
                <Upload size={20} className="text-gray-400 mb-1" />
                <span className="text-[10px] text-gray-400">Upload</span>
             </div>

             {/* Template Items */}
             {templates.map((tmpl) => (
                <div 
                  key={tmpl.id}
                  className={`relative aspect-[2/5] rounded-lg overflow-hidden cursor-pointer border-2 transition ${
                    selectedTemplate === tmpl.data ? 'border-green-500 ring-2 ring-green-500/50' : 'border-gray-600 hover:border-gray-400'
                  }`}
                  onClick={() => setSelectedTemplate(tmpl.data)}
                >
                  <img src={tmpl.data} alt={tmpl.name} className="w-full h-full object-cover" />
                  
                  {/* Tombol Hapus */}
                  <button 
                    onClick={(e) => { e.stopPropagation(); deleteTemplate(tmpl.id); }}
                    className="absolute top-1 right-1 bg-red-600/80 p-1 rounded-full text-white hover:bg-red-600"
                  >
                    <Trash2 size={10} />
                  </button>
                </div>
             ))}
          </div>

          <input 
            type="file" 
            accept="image/png" 
            ref={fileInputRef}
            onChange={handleFileUpload}
            className="hidden" 
          />
          
          {selectedTemplate ? (
             <div className="text-xs text-green-400 flex items-center gap-1 mt-2">
               <CheckCircle size={12} /> Template Aktif
             </div>
          ) : (
            <div className="text-xs text-gray-500 mt-2">Belum ada template dipilih</div>
          )}
        </div>

        {/* 2. Timer Control */}
        <div className="bg-gray-800 p-4 rounded-xl border border-gray-700">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2 text-pink-400">
            <Clock size={16} /> Timer
          </h3>
          <div className="flex gap-2">
            {TIMERS.map(t => (
              <button 
                key={t}
                onClick={() => setSelectedTimer(t)}
                disabled={isSessionActive}
                className={`flex-1 py-2 rounded-lg font-bold text-sm ${
                  selectedTimer === t ? 'bg-pink-600 text-white' : 'bg-gray-700 text-gray-300'
                }`}
              >
                {t}s
              </button>
            ))}
          </div>
        </div>

        {/* Action Button */}
        <div className="mt-auto pt-4">
          {!isSessionActive && currentStep !== 3 ? (
            <button
              onClick={startSession}
              disabled={isPrinting}
              className="w-full py-6 bg-gradient-to-r from-pink-600 to-purple-600 rounded-2xl font-bold text-xl hover:scale-[1.02] transition shadow-xl shadow-purple-900/50 flex items-center justify-center gap-2"
            >
              <Camera size={24} /> MULAI SESI
            </button>
          ) : currentStep === 3 ? (
            <div className="flex flex-col gap-3">
              <button 
                onClick={handlePrintAndSave} 
                disabled={isPrinting}
                className={`w-full py-5 rounded-xl font-bold text-lg flex items-center justify-center gap-2 shadow-lg ${
                  isPrinting 
                    ? 'bg-gray-600 cursor-wait' 
                    : 'bg-green-600 hover:bg-green-500 shadow-green-900/50'
                }`}
              >
                {isPrinting ? (
                  <> <Loader size={20} className="animate-spin" /> Mencetak... </>
                ) : (
                  <> <Printer size={24} /> SIMPAN & PRINT </>
                )}
              </button>

              <button 
                onClick={resetSession} 
                disabled={isPrinting}
                className="w-full py-3 bg-gray-700 rounded-xl font-bold hover:bg-gray-600 text-gray-300"
              >
                <RefreshCcw size={16} className="inline mr-2"/> Foto Ulang
              </button>
            </div>
          ) : (
             <div className="w-full py-6 bg-gray-800 rounded-2xl text-center border border-gray-700 animate-pulse text-xl font-bold text-pink-500">
               POSE! {currentStep + 1} / 3
             </div>
          )}
        </div>
      </div>

      {/* PANEL KANAN (PREVIEW) */}
      <div className="w-full md:w-2/3 flex justify-center items-center bg-gray-950 rounded-2xl border border-gray-800 p-8 overflow-hidden relative">
        
        {/* FLASH */}
        {flash && <div className="absolute inset-0 bg-white z-[60] opacity-80 transition-opacity duration-300"></div>}

        {/* COUNTDOWN */}
        {countdown !== null && (
          <div className="absolute inset-0 z-[55] flex items-center justify-center pointer-events-none">
            <div className="bg-black/50 backdrop-blur-md p-10 rounded-full">
              <span className="text-8xl font-black text-white animate-bounce">
                {countdown}
              </span>
            </div>
          </div>
        )}
        
        {/* STRIP CONTAINER */}
        <div 
          className="relative bg-white shadow-2xl overflow-hidden"
          style={{ height: '80vh', aspectRatio: '600 / 1500', maxWidth: '100%' }}
        >
          {/* SLOTS */}
          <div className="absolute inset-0 flex flex-col items-center justify-between py-[4%]">
            {[0, 1, 2].map((index) => (
              <div 
                key={index}
                className="relative bg-gray-200 overflow-hidden"
                style={{
                  width: '86%', 
                  height: '28%', 
                  // Highlight border jika ini giliran slot tersebut
                  border: isSessionActive && currentStep === index ? '4px solid #ec4899' : 'none'
                }}
              >
                {renderSlotContent(index)}
              </div>
            ))}
          </div>

          {/* TEMPLATE OVERLAY */}
          {selectedTemplate && (
            <img src={selectedTemplate} alt="Overlay" className="absolute inset-0 w-full h-full object-fill pointer-events-none z-10" />
          )}
        </div>
      </div>
      
      <canvas ref={canvasRef} className="hidden"></canvas>
    </div>
  );
};

export default PhotoBoothApp;