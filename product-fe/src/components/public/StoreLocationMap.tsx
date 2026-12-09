import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { STORE_COORDINATES, STORE_SETTINGS } from '../../utils/constants'

function makeIcon() {
  return L.divIcon({
    className: 'ff-store-marker',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#1d4ed8;border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,.35)"><div style="transform:rotate(45deg);width:10px;height:10px;border-radius:999px;background:#fff"></div></div>`,
    iconSize: [34, 42],
    iconAnchor: [17, 42],
    popupAnchor: [0, -34],
  })
}

export function StoreLocationMap() {
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const map = L.map(el, {
      center: [STORE_COORDINATES.lat, STORE_COORDINATES.lng],
      zoom: 16,
      scrollWheelZoom: false,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map)

    const marker = L.marker([STORE_COORDINATES.lat, STORE_COORDINATES.lng], { icon: makeIcon() }).addTo(map)
    marker.bindPopup(
      `<div style="font-size:12px;line-height:1.4"><strong>${STORE_SETTINGS.name}</strong><br/>${STORE_SETTINGS.address}<br/><span style="color:#475569">${STORE_SETTINGS.open_hours}</span></div>`,
    ).openPopup()

    return () => {
      map.remove()
    }
  }, [])

  return <div ref={containerRef} className="h-full min-h-[360px] w-full" aria-label="Peta lokasi toko" />
}

export default StoreLocationMap
