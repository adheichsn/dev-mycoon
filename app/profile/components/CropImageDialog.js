'use client';

import { useState, useCallback } from 'react';
import Cropper from 'react-easy-crop';
import { Dialog, DialogTitle, DialogActions, DialogContent, Button, Slider } from '@mui/material';
import getCroppedImg from './cropHelper';

export default function CropImageDialog({ open, imageSrc, onClose, onCropComplete }) {
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

    const onCropCompleteInternal = useCallback((_, croppedAreaPixels) => {
        setCroppedAreaPixels(croppedAreaPixels);
    }, []);

    const handleCropDone = async () => {
        const croppedImageBlob = await getCroppedImg(imageSrc, croppedAreaPixels);
        onCropComplete(croppedImageBlob);
        onClose();
    };

    return (
        <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
            <DialogTitle>Crop Gambar</DialogTitle>
            <DialogContent dividers sx={{ height: 400, position: 'relative' }}>
                <Cropper
                    image={imageSrc}
                    crop={crop}
                    zoom={zoom}
                    aspect={1}
                    onCropChange={setCrop}
                    onZoomChange={setZoom}
                    onCropComplete={onCropCompleteInternal}
                />
            </DialogContent>
            <DialogActions>
                <Slider
                    min={1}
                    max={3}
                    step={0.1}
                    value={zoom}
                    onChange={(e, z) => setZoom(z)}
                    sx={{ width: '80%', ml: 2 }}
                />
                <Button onClick={onClose}>BATAL</Button>
                <Button onClick={handleCropDone} variant="contained" color="error">CROP</Button>
            </DialogActions>
        </Dialog>
    );
}
