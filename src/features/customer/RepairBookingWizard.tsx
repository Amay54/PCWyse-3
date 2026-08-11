/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/exhaustive-deps, react-hooks/set-state-in-effect */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { FileUpload } from '@/components/ui/FileUpload';
import { pricingEngine } from '@/services/engines/pricingEngine';
import type { IssueCategory, PriorityLevel } from '@/services/engines/pricingEngine';
import { fileEngine } from '@/services/engines/fileEngine';
import { auditEngine } from '@/utils/auditEngine';
import { notificationEngine } from '@/services/engines/notificationEngine';
import { paymentEngine } from '@/services/engines/paymentEngine';
import { otpEngine } from '@/services/engines/otpEngine';
import { assignmentEngine } from '@/services/engines/assignmentEngine';
const Map = React.lazy(() => import('@/components/ui/Map'));
const TOMORROW_DATE_STRING = new Date(Date.now() + 86400000).toISOString().split('T')[0];

const dataURLtoFile = (dataurl: string, filename: string): File => {
  const arr = dataurl.split(',');
  const mime = arr[0].match(/:(.*?);/)?.[1] || '';
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new File([u8arr], filename, { type: mime });
};

const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371; // Radius of the earth in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in km
};

const SERVICE_CENTER_LAT = parseFloat(import.meta.env.VITE_SERVICE_CENTER_LAT || '28.6139');
const SERVICE_CENTER_LNG = parseFloat(import.meta.env.VITE_SERVICE_CENTER_LNG || '77.2090');
const SERVICE_CENTER_RADIUS_KM = parseFloat(import.meta.env.VITE_SERVICE_CENTER_RADIUS_KM || '50');

const parseAddressLabel = (landmarkStr: string): string => {
  if (landmarkStr && landmarkStr.startsWith('[')) {
    const match = landmarkStr.match(/^\[(.*?)\]/);
    if (match) return match[1];
  }
  return 'Home';
};

const parseLandmarkText = (landmarkStr: string): string => {
  if (landmarkStr && landmarkStr.startsWith('[')) {
    return landmarkStr.replace(/^\[.*?\]\s*/, '');
  }
  return landmarkStr || '';
};

export const RepairBookingWizard: React.FC = () => {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  // Always fetch fresh profile on mount to prevent stale phone_number banner issue (silent mode)
  useEffect(() => {
    refreshProfile(true);
  }, []);

  // Draft Recovery states
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [draftToRestore, setDraftToRestore] = useState<any>(null);
  const [isRestored, setIsRestored] = useState(false);

  // Wizard Steps: 1 to 7
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dynamic Catalog States
  const [deviceTypes, setDeviceTypes] = useState<any[]>([]);
  const [selectedDeviceType, setSelectedDeviceType] = useState<any>(null);
  const [deviceBrands, setDeviceBrands] = useState<any[]>([]);
  const [selectedBrandObj, setSelectedBrandObj] = useState<any>(null);
  const [deviceModels, setDeviceModels] = useState<any[]>([]);

  // Form Fields State
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [customBrandInput, setCustomBrandInput] = useState('');
  const [customModelInput, setCustomModelInput] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [category, setCategory] = useState<IssueCategory>('other');
  const [description, setDescription] = useState('');
  const [uploadedImage, setUploadedImage] = useState<File | null>(null);
  const [uploadedVideo, setUploadedVideo] = useState<File | null>(null);
  const [priority, setPriority] = useState<PriorityLevel>('standard');
  const [promoCode, setPromoCode] = useState('');

  // Date and Time selection
  const [preferredDate, setPreferredDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  });
  const [preferredTime, setPreferredTime] = useState('10:00 AM - 01:00 PM');

  // Address states
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  
  // New address states
  const [addressLine, setAddressLine] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [useNewAddress, setUseNewAddress] = useState(false);
  const [addressLabel, setAddressLabel] = useState('Home');
  const [gpsAccuracy, setGpsAccuracy] = useState('Approximate (drag pin to refine)');

  // Geocoding & Geolocation states
  const [latitude, setLatitude] = useState(28.6139);
  const [longitude, setLongitude] = useState(77.2090);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const reverseGeocode = async (lat: number, lng: number) => {
    // Always update coordinates first to keep UI and map in sync
    setLatitude(lat);
    setLongitude(lng);

    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
        headers: {
          'Accept-Language': 'en',
          'User-Agent': 'PCWyseApp/1.0'
        }
      });
      const data = await response.json();
      if (data && data.address) {
        const addr = data.address;
        const street = addr.road || addr.suburb || addr.neighbourhood || '';
        const house = addr.house_number || addr.building || '';
        const line = [house, street, addr.amenity].filter(Boolean).join(', ') || data.display_name.split(',')[0];
        
        setAddressLine(line || '');
        
        // Resolve city
        let parsedCity = addr.city || addr.town || addr.village || addr.municipality || addr.county || '';
        
        // Resolve state
        let parsedState = addr.state || '';
        const iso = addr['ISO3166-2-lvl4'] || '';
        if (iso === 'IN-DL') {
          parsedState = 'Delhi';
        } else if (iso === 'IN-KA') {
          parsedState = 'Karnataka';
        } else if (iso === 'IN-HR') {
          parsedState = 'Haryana';
        } else if (iso === 'IN-UP') {
          parsedState = 'Uttar Pradesh';
        }

        if (data.display_name) {
          const parts = data.display_name.split(',').map((p: string) => p.trim());
          if (parts.includes('Delhi')) {
            parsedState = 'Delhi';
            if (!parsedCity || parsedCity.toLowerCase() === 'bengaluru') {
              parsedCity = 'Delhi';
            }
          }
        }

        // Fallbacks for Delhi NCR
        if (!parsedState) {
          parsedState = 'Delhi';
        }
        if (!parsedCity) {
          parsedCity = parsedState === 'Delhi' ? 'Delhi' : 'New Delhi';
        }

        setCity(parsedCity);
        setStateName(parsedState);
        setPostalCode(addr.postcode || '');
      }
    } catch (err) {
      console.error('Reverse geocoding failed:', err);
    }
  };

  const handleSearchAddress = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=1&addressdetails=1`, {
        headers: {
          'Accept-Language': 'en',
          'User-Agent': 'PCWyseApp/1.0'
        }
      });
      const data = await response.json();
      if (data && data.length > 0) {
        const result = data[0];
        const lat = parseFloat(result.lat);
        const lng = parseFloat(result.lon);
        setGpsAccuracy('Search Located Address');
        
        // Always update coordinates first
        setLatitude(lat);
        setLongitude(lng);

        if (result.address) {
          const addr = result.address;
          const street = addr.road || addr.suburb || addr.neighbourhood || '';
          const house = addr.house_number || addr.building || '';
          const line = [house, street, addr.amenity].filter(Boolean).join(', ') || result.display_name.split(',')[0];
          
          setAddressLine(line || '');
          
          // Resolve city
          let parsedCity = addr.city || addr.town || addr.village || addr.municipality || addr.county || '';
          
          // Resolve state
          let parsedState = addr.state || '';
          const iso = addr['ISO3166-2-lvl4'] || '';
          if (iso === 'IN-DL') {
            parsedState = 'Delhi';
          } else if (iso === 'IN-KA') {
            parsedState = 'Karnataka';
          } else if (iso === 'IN-HR') {
            parsedState = 'Haryana';
          } else if (iso === 'IN-UP') {
            parsedState = 'Uttar Pradesh';
          }

          if (result.display_name) {
            const parts = result.display_name.split(',').map((p: string) => p.trim());
            if (parts.includes('Delhi')) {
              parsedState = 'Delhi';
              if (!parsedCity || parsedCity.toLowerCase() === 'bengaluru') {
                parsedCity = 'Delhi';
              }
            }
          }

          // Fallbacks for Delhi NCR
          if (!parsedState) {
            parsedState = 'Delhi';
          }
          if (!parsedCity) {
            parsedCity = parsedState === 'Delhi' ? 'Delhi' : 'New Delhi';
          }

          setCity(parsedCity);
          setStateName(parsedState);
          setPostalCode(addr.postcode || '');
        } else {
          // If no address field directly on search result, reverse geocode
          await reverseGeocode(lat, lng);
        }

        toast.success('Address located successfully!');
      } else {
        toast.warning('Location not found. Try entering coordinates or a broader search.');
      }
    } catch (err) {
      console.error(err);
      toast.error('Search failed. Please try again.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      toast.warning('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setGpsAccuracy('GPS High Accuracy (±10m)');
        await reverseGeocode(lat, lng);
        toast.success('Current location detected!');
      },
      (error) => {
        console.error(error);
        toast.error('Failed to detect location. Please check browser permissions.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // File paths returned by FileEngine upload
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);


  async function fetchSavedAddresses() {
    try {
      const { data, error } = await (supabase
        .from('customer_addresses') as any)
        .select('*')
        .eq('customer_id', profile?.id || user?.id);

      if (error) throw error;
      setSavedAddresses(data || []);
      
      const def = data?.find((a: any) => a.is_default);
      if (def) {
        setSelectedAddressId(def.id);
      } else if (data && data.length > 0) {
        setSelectedAddressId(data[0].id);
      } else {
        setUseNewAddress(true);
      }
    } catch (err: any) {
      console.error(err);
    }
  }

  useEffect(() => {
    if (user?.id) {
      fetchSavedAddresses();
    }
  }, [user?.id]);

  const CATALOG_DICTIONARY: Record<string, { brands: { id: string; name: string; models: string[] }[] }> = {
    laptop: {
      brands: [
        { id: 'b_dell', name: 'Dell', models: ['Inspiron', 'Latitude', 'Vostro', 'XPS', 'Alienware', 'Precision', 'G15 / G16'] },
        { id: 'b_hp', name: 'HP', models: ['Pavilion', 'Envy', 'Spectre', 'Omen', 'ProBook', 'EliteBook', 'Victus', 'ZBook'] },
        { id: 'b_lenovo', name: 'Lenovo', models: ['ThinkPad', 'IdeaPad', 'Yoga', 'Legion', 'Slim', 'LOQ'] },
        { id: 'b_apple', name: 'Apple', models: ['MacBook Air M1', 'MacBook Air M2', 'MacBook Air M3', 'MacBook Pro 13"', 'MacBook Pro 14"', 'MacBook Pro 16"'] },
        { id: 'b_asus', name: 'Asus', models: ['ROG Strix', 'ROG Zephyrus', 'TUF Gaming', 'ZenBook', 'VivoBook', 'ProArt'] },
        { id: 'b_acer', name: 'Acer', models: ['Nitro 5', 'Nitro 16', 'Predator Helios', 'Aspire', 'Swift', 'Spin'] },
        { id: 'b_msi', name: 'MSI', models: ['Stealth', 'Raider', 'Katana', 'Modern', 'GF63', 'Cyborg'] },
        { id: 'b_samsung', name: 'Samsung', models: ['Galaxy Book 3 Pro', 'Galaxy Book 4 Ultra', 'Galaxy Book Flex', 'Notebook 9'] },
        { id: 'b_sony', name: 'Sony', models: ['VAIO Fit', 'VAIO E Series', 'VAIO SX14'] },
      ],
    },
    desktop: {
      brands: [
        { id: 'b_dt_dell', name: 'Dell', models: ['OptiPlex 7090', 'Inspiron Desktop', 'XPS Desktop 8960', 'Alienware Aurora R16'] },
        { id: 'b_dt_hp', name: 'HP', models: ['ProDesk 400', 'EliteDesk 800', 'Pavilion Desktop', 'Omen 45L'] },
        { id: 'b_dt_lenovo', name: 'Lenovo', models: ['ThinkCentre M90', 'IdeaCentre 5', 'Legion Tower 7i'] },
        { id: 'b_dt_apple', name: 'Apple', models: ['Mac Studio M2 Ultra', 'Mac Mini M2', 'iMac 24" M3', 'Mac Pro'] },
        { id: 'b_dt_custom', name: 'Custom Build', models: ['Custom Gaming Rig', 'Workstation Desktop', 'Mini ITX PC'] },
      ],
    },
    gaming_pc: {
      brands: [
        { id: 'b_gpc_custom', name: 'Custom Rig', models: ['Intel Core i9 + RTX 4090', 'Intel Core i7 + RTX 4080', 'AMD Ryzen 9 + RTX 4090', 'AMD Ryzen 7 + RTX 4070 Ti'] },
        { id: 'b_gpc_alienware', name: 'Alienware', models: ['Aurora R16', 'Aurora R15 AMD', 'Aurora R14 Ryzen'] },
        { id: 'b_gpc_asus', name: 'ASUS ROG', models: ['ROG Strix G16CH', 'ROG Hyperion GR701', 'ROG G22CH'] },
        { id: 'b_gpc_hp', name: 'HP Omen', models: ['Omen 45L GT22', 'Omen 40L GT21', 'Omen 25L'] },
        { id: 'b_gpc_msi', name: 'MSI Gaming', models: ['Aegis RS 14th', 'Infinite RS 13th', 'Codex R2'] },
      ],
    },
    mobile: {
      brands: [
        { id: 'b_mob_apple', name: 'Apple iPhone', models: ['iPhone 15 Pro Max', 'iPhone 15 Pro', 'iPhone 15', 'iPhone 14 Pro Max', 'iPhone 14', 'iPhone 13', 'iPhone 12'] },
        { id: 'b_mob_samsung', name: 'Samsung Galaxy', models: ['Galaxy S24 Ultra', 'Galaxy S24+', 'Galaxy S23 Ultra', 'Galaxy Z Fold 5', 'Galaxy Z Flip 5', 'Galaxy A54'] },
        { id: 'b_mob_oneplus', name: 'OnePlus', models: ['OnePlus 12', 'OnePlus 12R', 'OnePlus 11', 'OnePlus Nord 3'] },
        { id: 'b_mob_pixel', name: 'Google Pixel', models: ['Pixel 8 Pro', 'Pixel 8', 'Pixel 7a', 'Pixel 6 Pro'] },
        { id: 'b_mob_xiaomi', name: 'Xiaomi / Redmi', models: ['Xiaomi 14 Pro', 'Redmi Note 13 Pro+', 'Poco F5 Pro'] },
        { id: 'b_mob_vivo', name: 'Vivo', models: ['Vivo X100 Pro', 'Vivo V30 Pro', 'Vivo Y200'] },
        { id: 'b_mob_oppo', name: 'Oppo', models: ['Oppo Reno 11 Pro', 'Oppo Find N3 Flip'] },
      ],
    },
    tablet: {
      brands: [
        { id: 'b_tab_apple', name: 'Apple iPad', models: ['iPad Pro 12.9" M2', 'iPad Pro 11" M2', 'iPad Air 5th Gen', 'iPad 10th Gen', 'iPad Mini 6'] },
        { id: 'b_tab_samsung', name: 'Samsung Galaxy Tab', models: ['Galaxy Tab S9 Ultra', 'Galaxy Tab S9+', 'Galaxy Tab S8', 'Galaxy Tab A9+'] },
        { id: 'b_tab_lenovo', name: 'Lenovo Tab', models: ['Tab P12 Pro', 'Tab M10 Plus Gen 3'] },
        { id: 'b_tab_oneplus', name: 'OnePlus Pad', models: ['OnePlus Pad 11.6"', 'OnePlus Pad Go'] },
      ],
    },
    printer: {
      brands: [
        { id: 'b_prn_hp', name: 'HP Printer', models: ['LaserJet Pro MFP M428fdw', 'DeskJet Ink Advantage 2776', 'Smart Tank 580'] },
        { id: 'b_prn_canon', name: 'Canon Printer', models: ['PIXMA G3010 Ink Tank', 'imageCLASS MF244dw', 'MAXIFY GX6070'] },
        { id: 'b_prn_epson', name: 'Epson Printer', models: ['EcoTank L3250 WiFi', 'EcoTank L3150', 'WorkForce Pro WF-C5790'] },
        { id: 'b_prn_brother', name: 'Brother Printer', models: ['DCP-L2541DW Auto Duplex', 'HL-L2321D Laser', 'MFC-T920DW'] },
      ],
    },
    router: {
      brands: [
        { id: 'b_rtr_tplink', name: 'TP-Link', models: ['Archer AX73 WiFi 6', 'Archer C6 AC1200', 'Deco X50 Mesh (3-Pack)'] },
        { id: 'b_rtr_netgear', name: 'Netgear', models: ['Nighthawk AX5400 (RAX50)', 'Orbi WiFi 6 Mesh (RBK752)'] },
        { id: 'b_rtr_asus', name: 'ASUS Router', models: ['RT-AX88U Pro AX6000', 'ROG Rapture GT-AXE16000'] },
        { id: 'b_rtr_dlink', name: 'D-Link', models: ['DIR-825 AC1200', 'EXO AX1500 Mesh'] },
      ],
    },
    camera: {
      brands: [
        { id: 'b_cam_canon', name: 'Canon EOS', models: ['EOS R6 Mark II Mirrorless', 'EOS 1500D DSLR', 'EOS 90D', 'PowerShot G7 X Mark III'] },
        { id: 'b_cam_nikon', name: 'Nikon Z / D', models: ['Nikon Z6 II Mirrorless', 'Nikon Z50', 'Nikon D5600 DSLR', 'Nikon D7500'] },
        { id: 'b_cam_sony', name: 'Sony Alpha', models: ['Alpha 7 IV Full-Frame', 'Alpha 6700 APS-C', 'ZV-E10 Vlog Camera', 'Cyber-shot RX100 VII'] },
        { id: 'b_cam_fuji', name: 'Fujifilm', models: ['Fujifilm X-T5', 'Fujifilm X-S20', 'Fujifilm X100V'] },
      ],
    },
    gaming_console: {
      brands: [
        { id: 'b_con_sony', name: 'Sony PlayStation', models: ['PlayStation 5 Disc Edition', 'PlayStation 5 Digital Edition', 'PlayStation 4 Pro 1TB', 'PlayStation 4 Slim'] },
        { id: 'b_con_ms', name: 'Microsoft Xbox', models: ['Xbox Series X 1TB', 'Xbox Series S 512GB', 'Xbox One X 1TB'] },
        { id: 'b_con_nintendo', name: 'Nintendo', models: ['Nintendo Switch OLED', 'Nintendo Switch Lite', 'Nintendo Switch V2'] },
      ],
    },
    television: {
      brands: [
        { id: 'b_tv_samsung', name: 'Samsung TV', models: ['Neo QLED 4K 65"', 'Crystal 4K UHD 55"', 'OLED 4K 55"', 'The Frame QLED'] },
        { id: 'b_tv_sony', name: 'Sony Bravia', models: ['Bravia XR OLED 55" A80L', 'Bravia Google TV 43" X74L', 'Bravia 4K 65" X80L'] },
        { id: 'b_tv_lg', name: 'LG TV', models: ['OLED C3 4K 55"', 'QNED 4K 65"', 'Nanocell 4K 50"'] },
        { id: 'b_tv_mi', name: 'Xiaomi / Mi TV', models: ['Xiaomi Smart TV X 55"', 'Mi TV 4X 50"', 'Xiaomi OLED Vision'] },
      ],
    },
    air_conditioner: {
      brands: [
        { id: 'b_ac_daikin', name: 'Daikin AC', models: ['Inverter Split AC 1.5 Ton 5 Star', 'Inverter Split AC 1 Ton 3 Star', 'Fixed Speed Window AC 1.5 Ton'] },
        { id: 'b_ac_voltas', name: 'Voltas AC', models: ['Adjustable Inverter Split AC 1.5 Ton 5 Star', 'Window AC 1.5 Ton 3 Star'] },
        { id: 'b_ac_bluestar', name: 'Blue Star AC', models: ['Heavy Duty Inverter Split AC 1.5 Ton', 'Window AC 1 Ton'] },
        { id: 'b_ac_lg', name: 'LG AC', models: ['Dual Inverter Split AC 1.5 Ton 5 Star AI', 'Dual Inverter Window AC 1.5 Ton'] },
      ],
    },
    refrigerator: {
      brands: [
        { id: 'b_frg_lg', name: 'LG Refrigerator', models: ['Smart Inverter Double Door 260L', 'Side-by-Side InstaView 674L', 'Single Door 190L'] },
        { id: 'b_frg_samsung', name: 'Samsung Refrigerator', models: ['Convertible 5-in-1 Double Door 301L', 'Family Hub Side-by-Side 650L', 'Single Door Digital Inverter 198L'] },
        { id: 'b_frg_whirlpool', name: 'Whirlpool', models: ['Intellifresh Convertible 265L', 'Royal Triple Door 300L'] },
      ],
    },
  };

  const DEFAULT_FALLBACK_DEVICE_TYPES = [
    { id: 'dt_laptop', name: 'Laptop', code: 'laptop', icon: '💻', is_enabled: true, is_archived: false, display_order: 1 },
    { id: 'dt_desktop', name: 'Desktop', code: 'desktop', icon: '🖥️', is_enabled: true, is_archived: false, display_order: 2 },
    { id: 'dt_gaming_pc', name: 'Gaming PC', code: 'gaming_pc', icon: '🎮', is_enabled: true, is_archived: false, display_order: 3 },
    { id: 'dt_mobile', name: 'Mobile', code: 'mobile', icon: '📱', is_enabled: true, is_archived: false, display_order: 4 },
    { id: 'dt_tablet', name: 'Tablet', code: 'tablet', icon: '📱', is_enabled: true, is_archived: false, display_order: 5 },
    { id: 'dt_printer', name: 'Printer', code: 'printer', icon: '🖨️', is_enabled: true, is_archived: false, display_order: 6 },
    { id: 'dt_router', name: 'Router', code: 'router', icon: '🌐', is_enabled: true, is_archived: false, display_order: 7 },
    { id: 'dt_camera', name: 'Camera', code: 'camera', icon: '📷', is_enabled: true, is_archived: false, display_order: 8 },
    { id: 'dt_gaming_console', name: 'Gaming Console', code: 'gaming_console', icon: '🕹️', is_enabled: true, is_archived: false, display_order: 9 },
    { id: 'dt_television', name: 'Television', code: 'television', icon: '📺', is_enabled: false, is_archived: false, display_order: 10 },
    { id: 'dt_refrigerator', name: 'Refrigerator', code: 'refrigerator', icon: '🧊', is_enabled: false, is_archived: false, display_order: 11 },
    { id: 'dt_air_conditioner', name: 'Air Conditioner', code: 'air_conditioner', icon: '❄️', is_enabled: false, is_archived: false, display_order: 12 },
    { id: 'dt_washing_machine', name: 'Washing Machine', code: 'washing_machine', icon: '🧺', is_enabled: false, is_archived: false, display_order: 13 },
    { id: 'dt_microwave', name: 'Microwave', code: 'microwave', icon: '🍿', is_enabled: false, is_archived: false, display_order: 14 },
    { id: 'dt_water_purifier', name: 'Water Purifier', code: 'water_purifier', icon: '💧', is_enabled: false, is_archived: false, display_order: 15 },
    { id: 'dt_smart_watch', name: 'Smart Watch', code: 'smart_watch', icon: '⌚', is_enabled: false, is_archived: false, display_order: 16 },
  ];

  // Fetch device types dynamically from DB with fallback
  useEffect(() => {
    async function loadDeviceTypes() {
      try {
        const { data } = await (supabase
          .from('device_types') as any)
          .select('*')
          .eq('is_archived', false)
          .order('display_order', { ascending: true });

        let finalTypes = data && data.length > 0 ? data : DEFAULT_FALLBACK_DEVICE_TYPES;

        // Apply persistent toggle overrides
        try {
          const cachedOverrides = JSON.parse(localStorage.getItem('pcwyse_device_toggles') || '{}');
          if (Object.keys(cachedOverrides).length > 0) {
            finalTypes = finalTypes.map((d: any) => {
              if (cachedOverrides[d.code] !== undefined) return { ...d, is_enabled: cachedOverrides[d.code] };
              if (cachedOverrides[d.id] !== undefined) return { ...d, is_enabled: cachedOverrides[d.id] };
              return d;
            });
          }
        } catch (err) {
          console.error('Failed to read cached overrides:', err);
        }

        setDeviceTypes(finalTypes);
        const activeItem = finalTypes.find((d: any) => d.is_enabled && d.code === 'laptop') || finalTypes.find((d: any) => d.is_enabled) || finalTypes[0];
        setSelectedDeviceType(activeItem);
      } catch (err) {
        console.error('Failed to load device_types, using fallback:', err);
        setDeviceTypes(DEFAULT_FALLBACK_DEVICE_TYPES);
        setSelectedDeviceType(DEFAULT_FALLBACK_DEVICE_TYPES[0]);
      }
    }
    loadDeviceTypes();
  }, []);

  // Fetch device brands dynamically when selectedDeviceType changes
  useEffect(() => {
    async function loadBrands() {
      if (!selectedDeviceType) {
        setDeviceBrands([]);
        setSelectedBrandObj(null);
        setBrand('');
        return;
      }

      const deviceCode = (selectedDeviceType.code || selectedDeviceType.name || 'laptop').toLowerCase().replace(/\s+/g, '_');
      const fallbackEntry = CATALOG_DICTIONARY[deviceCode] || CATALOG_DICTIONARY['laptop'];

      try {
        let fetchedData: any[] = [];
        if (selectedDeviceType.id) {
          const { data } = await (supabase
            .from('device_brands') as any)
            .select('*')
            .eq('device_type_id', selectedDeviceType.id)
            .eq('is_enabled', true)
            .eq('is_archived', false)
            .order('display_order', { ascending: true });

          if (data && data.length > 0) {
            fetchedData = data;
          }
        }

        const finalBrands = fetchedData.length > 0 ? fetchedData : fallbackEntry.brands;
        setDeviceBrands(finalBrands);
        setSelectedBrandObj(finalBrands[0]);
        setBrand(finalBrands[0].name);
      } catch (err) {
        console.error('Failed to load brands, using catalog dictionary:', err);
        setDeviceBrands(fallbackEntry.brands);
        setSelectedBrandObj(fallbackEntry.brands[0]);
        setBrand(fallbackEntry.brands[0].name);
      }
    }
    loadBrands();
  }, [selectedDeviceType]);

  // Fetch models dynamically when selectedBrandObj changes
  useEffect(() => {
    async function loadModels() {
      if (!selectedBrandObj) {
        setDeviceModels([]);
        setModel('');
        return;
      }

      try {
        let fetchedModels: any[] = [];

        if (selectedBrandObj.models && Array.isArray(selectedBrandObj.models)) {
          fetchedModels = selectedBrandObj.models.map((mName: string, idx: number) => ({
            id: `m_${selectedBrandObj.id || 'b'}_${idx}`,
            name: mName,
          }));
        } else if (selectedBrandObj.id) {
          const { data } = await (supabase
            .from('device_models') as any)
            .select('*')
            .eq('brand_id', selectedBrandObj.id)
            .eq('is_enabled', true)
            .eq('is_archived', false)
            .order('display_order', { ascending: true });

          if (data && data.length > 0) {
            fetchedModels = data;
          }
        }

        if (fetchedModels.length === 0) {
          const deviceCode = (selectedDeviceType?.code || 'laptop').toLowerCase().replace(/\s+/g, '_');
          const fallbackEntry = CATALOG_DICTIONARY[deviceCode] || CATALOG_DICTIONARY['laptop'];
          const matchedBrand = fallbackEntry.brands.find(
            (b) => b.name.toLowerCase() === selectedBrandObj.name?.toLowerCase()
          );
          if (matchedBrand && matchedBrand.models) {
            fetchedModels = matchedBrand.models.map((mName: string, idx: number) => ({
              id: `m_fb_${idx}`,
              name: mName,
            }));
          }
        }

        setDeviceModels(fetchedModels);
        if (fetchedModels.length > 0) {
          setModel(fetchedModels[0].name);
        } else {
          setModel('');
        }
      } catch (err) {
        console.error('Failed to load models:', err);
        setDeviceModels([]);
        setModel('');
      }
    }
    loadModels();
  }, [selectedBrandObj, selectedDeviceType]);

  // Load coordinates and parse address label when a saved address is selected
  useEffect(() => {
    if (!useNewAddress && selectedAddressId) {
      const addr = savedAddresses.find((a) => a.id === selectedAddressId);
      if (addr) {
        if (addr.latitude !== undefined && addr.latitude !== null) {
          setLatitude(addr.latitude);
        }
        if (addr.longitude !== undefined && addr.longitude !== null) {
          setLongitude(addr.longitude);
        }
        if (addr.landmark) {
          const parsedLabel = parseAddressLabel(addr.landmark);
          setAddressLabel(parsedLabel);
        } else {
          setAddressLabel('Home');
        }
        setGpsAccuracy('Saved Address Position');
      }
    }
  }, [selectedAddressId, useNewAddress, savedAddresses]);

  // Load draft check on mount
  useEffect(() => {
    try {
      const draftJson = localStorage.getItem('booking_draft_v1');
      if (draftJson) {
        const parsed = JSON.parse(draftJson);
        // Expiry check: 24 hours
        if (parsed && parsed.timestamp && Date.now() - parsed.timestamp < 24 * 60 * 60 * 1000) {
          setDraftToRestore(parsed);
          setShowRestoreModal(true);
          return;
        } else {
          localStorage.removeItem('booking_draft_v1');
        }
      }
    } catch (err) {
      console.error('Failed to parse draft from localStorage:', err);
    }
    setIsRestored(true);
  }, []);

  const handleRestoreDraft = () => {
    if (!draftToRestore) {
      setIsRestored(true);
      setShowRestoreModal(false);
      return;
    }

    const d = draftToRestore;
    if (d.currentStep) setCurrentStep(d.currentStep);
    if (d.brand) setBrand(d.brand);
    if (d.model) setModel(d.model);
    if (d.serialNumber) setSerialNumber(d.serialNumber);
    if (d.category) setCategory(d.category);
    if (d.description) setDescription(d.description);
    if (d.priority) setPriority(d.priority);
    if (d.promoCode) setPromoCode(d.promoCode);
    if (d.preferredDate) setPreferredDate(d.preferredDate);
    if (d.preferredTime) setPreferredTime(d.preferredTime);
    if (d.selectedAddressId) setSelectedAddressId(d.selectedAddressId);
    if (d.addressLine) setAddressLine(d.addressLine);
    if (d.landmark) setLandmark(d.landmark);
    if (d.city) setCity(d.city);
    if (d.stateName) setStateName(d.stateName);
    if (d.postalCode) setPostalCode(d.postalCode);
    if (d.useNewAddress !== undefined) setUseNewAddress(d.useNewAddress);
    if (d.latitude) setLatitude(d.latitude);
    if (d.longitude) setLongitude(d.longitude);
    if (d.addressLabel) setAddressLabel(d.addressLabel);
    if (d.gpsAccuracy) setGpsAccuracy(d.gpsAccuracy);

    // Recreate files if available
    try {
      if (d.imageDraft && d.imageDraft.dataUrl) {
        const file = dataURLtoFile(d.imageDraft.dataUrl, d.imageDraft.name);
        setUploadedImage(file);
      }
      if (d.videoDraft && d.videoDraft.dataUrl) {
        const file = dataURLtoFile(d.videoDraft.dataUrl, d.videoDraft.name);
        setUploadedVideo(file);
      }
    } catch (err) {
      console.error('Failed to restore draft files:', err);
      toast.warning('Draft restored, but files could not be loaded. Please re-select them.');
    }

    toast.success('Previous booking draft restored!');
    setIsRestored(true);
    setShowRestoreModal(false);
  };

  const handleStartFresh = () => {
    localStorage.removeItem('booking_draft_v1');
    setIsRestored(true);
    setShowRestoreModal(false);
    toast.success('Started a new fresh booking.');
  };

  // Save draft automatically when any input changes
  useEffect(() => {
    if (!isRestored) return;

    const saveTimeout = setTimeout(async () => {
      try {
        const draft: any = {
          currentStep,
          brand,
          model,
          serialNumber,
          category,
          description,
          priority,
          promoCode,
          preferredDate,
          preferredTime,
          selectedAddressId,
          addressLine,
          landmark,
          city,
          stateName,
          postalCode,
          useNewAddress,
          latitude,
          longitude,
          addressLabel,
          gpsAccuracy,
          timestamp: Date.now(),
        };

        // Asynchronously serialize files if present
        if (uploadedImage) {
          draft.imageDraft = {
            name: uploadedImage.name,
            type: uploadedImage.type,
          };
          try {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsDataURL(uploadedImage);
            });
            draft.imageDraft.dataUrl = dataUrl;
          } catch (err) {
            console.error('Failed to serialize image file:', err);
            draft.imageDraft.isLost = true;
          }
        }

        if (uploadedVideo) {
          draft.videoDraft = {
            name: uploadedVideo.name,
            type: uploadedVideo.type,
          };
          try {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsDataURL(uploadedVideo);
            });
            draft.videoDraft.dataUrl = dataUrl;
          } catch (err) {
            console.error('Failed to serialize video file:', err);
            draft.videoDraft.isLost = true;
          }
        }

        localStorage.setItem('booking_draft_v1', JSON.stringify(draft));
      } catch (err: any) {
        if (err.name === 'QuotaExceededError' || err.code === 22) {
          console.warn('LocalStorage quota exceeded. Saving draft metadata only.');
          try {
            const cleanDraftJson = localStorage.getItem('booking_draft_v1');
            if (cleanDraftJson) {
              const cleanDraft = JSON.parse(cleanDraftJson);
              if (cleanDraft.imageDraft) delete cleanDraft.imageDraft.dataUrl;
              if (cleanDraft.videoDraft) delete cleanDraft.videoDraft.dataUrl;
              localStorage.setItem('booking_draft_v1', JSON.stringify(cleanDraft));
            }
          } catch (e) {
            console.error('Failed to salvage draft metadata:', e);
          }
        } else {
          console.error('Failed to save booking draft:', err);
        }
      }
    }, 1000); // 1-second debounce

    return () => clearTimeout(saveTimeout);
  }, [
    isRestored,
    currentStep,
    brand,
    model,
    serialNumber,
    category,
    description,
    priority,
    promoCode,
    preferredDate,
    preferredTime,
    selectedAddressId,
    addressLine,
    landmark,
    city,
    stateName,
    postalCode,
    useNewAddress,
    latitude,
    longitude,
    uploadedImage,
    uploadedVideo,
    addressLabel,
    gpsAccuracy,
  ]);

  const distanceKm = calculateDistance(latitude, longitude, SERVICE_CENTER_LAT, SERVICE_CENTER_LNG);
  const isServiceable = distanceKm <= SERVICE_CENTER_RADIUS_KM;

  // Pricing breakdown computed by pricingEngine
  const pricingBreakdown = pricingEngine.calculatePrice({
    issueCategory: category,
    priority: priority,
    distanceKm: isServiceable ? distanceKm : 5,
    discountCode: promoCode,
  });

  const handleNextStep = () => {
    // Basic step validation
    if (currentStep === 1 && (!brand || !model)) {
      toast.warning('Please enter your laptop brand and model name.');
      return;
    }
    if (currentStep === 2) {
      if (!isServiceable) {
        toast.error(`Selected location is not serviceable. Max service limit is ${SERVICE_CENTER_RADIUS_KM} KM from Hub.`);
        return;
      }
      if (useNewAddress && (!addressLine || !city || !stateName || !postalCode)) {
        toast.warning('Please fill in all address details.');
        return;
      }
      if (!useNewAddress && !selectedAddressId) {
        toast.warning('Please select a saved pickup address.');
        return;
      }
    }
    if (currentStep === 4 && !description) {
      toast.warning('Please enter a detailed description of the laptop issue.');
      return;
    }
    setCurrentStep((prev) => Math.min(prev + 1, 7));
  };

  const handlePrevStep = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const handleImageSelect = async (file: File) => {
    const check = fileEngine.validateFile(file, ['image/*'], 5);
    if (!check.isValid) {
      toast.error(check.error || 'Invalid image file.');
      return;
    }
    setUploadedImage(file);
    toast.success('Image selected.');
  };

  const handleVideoSelect = async (file: File) => {
    const check = fileEngine.validateFile(file, ['video/*'], 20);
    if (!check.isValid) {
      toast.error(check.error || 'Invalid video file.');
      return;
    }
    setUploadedVideo(file);
    toast.success('Video selected.');
  };

  const handleUploadFilesToStorage = async (): Promise<{ imagePath: string | null; videoPath: string | null } | null> => {
    setIsUploadingFiles(true);
    try {
      let imgPath: string | null = null;
      let vidPath: string | null = null;

      // 1. Upload Image if exists
      if (uploadedImage) {
        // eslint-disable-next-line react-hooks/purity
        const path = `${user?.id}/${Date.now()}_${uploadedImage.name}`;
        const uploadRes = await fileEngine.uploadFile('repair-images', path, uploadedImage);
        if (!uploadRes.success) throw new Error(uploadRes.error);
        imgPath = uploadRes.filePath || null;
      }

      // 2. Upload Video if exists
      if (uploadedVideo) {
        // eslint-disable-next-line react-hooks/purity
        const path = `${user?.id}/${Date.now()}_${uploadedVideo.name}`;
        const uploadRes = await fileEngine.uploadFile('repair-videos', path, uploadedVideo);
        if (!uploadRes.success) throw new Error(uploadRes.error);
        vidPath = uploadRes.filePath || null;
      }

      return { imagePath: imgPath, videoPath: vidPath };
    } catch (err: any) {
      toast.error(err.message || 'File upload failed.');
      return null;
    } finally {
      setIsUploadingFiles(false);
    }
  };

  const handleSubmitBooking = async () => {
    setIsSubmitting(true);

    // BUG 2 FIX: Validate Indian mobile phone number before proceeding
    const phoneNumber = profile?.phone_number || '';
    const indianMobileRegex = /^[6-9]\d{9}$/;
    const normalizedPhone = phoneNumber.replace(/[\s\-+]/g, '').replace(/^91/, '');
    if (!normalizedPhone || !indianMobileRegex.test(normalizedPhone)) {
      toast.error('A valid Indian mobile number is required to book a repair. Please update your profile with a 10-digit phone number starting with 6, 7, 8, or 9.');
      setIsSubmitting(false);
      return;
    }

    // 1. Upload files first if selected
    const uploadedPaths = await handleUploadFilesToStorage();
    if (!uploadedPaths) {
      setIsSubmitting(false);
      return;
    }
    try {
      let finalAddressId = selectedAddressId;
      let finalLat = latitude;
      let finalLng = longitude;

      // 1. Customer Address
      if (useNewAddress) {
        const finalLandmark = landmark ? `[${addressLabel}] ${landmark}` : `[${addressLabel}]`;
        const { data: addrData, error: addrError } = await (supabase
          .from('customer_addresses') as any)
          .insert({
            customer_id: profile?.id || user?.id,
            address_line: addressLine,
            landmark: finalLandmark,
            city,
            state: stateName,
            postal_code: postalCode,
            latitude,
            longitude,
            is_default: savedAddresses.length === 0,
          })
          .select()
          .single();

        if (addrError) {
          console.error('[DIAGNOSTIC] customer_addresses INSERT failed:', {
            code: addrError.code,
            message: addrError.message,
            details: addrError.details,
          });
          throw addrError;
        }
        finalAddressId = addrData.id;
        finalLat = addrData.latitude;
        finalLng = addrData.longitude;
      } else {
        const savedAddr = savedAddresses.find((a) => a.id === selectedAddressId);
        if (savedAddr) {
          finalLat = savedAddr.latitude;
          finalLng = savedAddr.longitude;
        }
      }

      // 2. Map Validation
      if (finalLat === null || finalLng === null || isNaN(finalLat) || isNaN(finalLng) || finalLat === 0 || finalLng === 0) {
        throw new Error('Invalid coordinates. Please pin a valid location on the map.');
      }
      
      const checkDist = calculateDistance(finalLat, finalLng, SERVICE_CENTER_LAT, SERVICE_CENTER_LNG);
      if (checkDist > SERVICE_CENTER_RADIUS_KM) {
        throw new Error(`Selected location is not serviceable. Max service limit is ${SERVICE_CENTER_RADIUS_KM} KM from Hub.`);
      }

      // 3. Map priority string
      const dbPriorityType = 
        priority === 'urgent' 
          ? 'Emergency' 
          : priority === 'express' 
          ? 'Express' 
          : 'Normal';

      // 4. Insert repair request record to Supabase
      console.log('[TRACE] RepairBookingWizard.tsx:705 Inserting repair_requests record...');
      const { data: repairData, error: repError } = await (supabase.from('repair_requests') as any)
        .insert({
          customer_id: profile?.id || user?.id,
          brand: brand,
          model: model,
          serial_number: serialNumber || null,
          problem_category: category,
          problem_description: description,
          estimated_price: pricingBreakdown.totalPrice,
          priority_type: dbPriorityType,
          pickup_address_id: finalAddressId,
          // Store resolved coordinates directly so process_dispatch_queue can read
          // them without a secondary join on customer_addresses (which is RLS-blocked
          // when the trigger fires without an authenticated session context).
          pickup_lat: finalLat,
          pickup_lng: finalLng,
          preferred_date: preferredDate,
          preferred_time: preferredTime,
          repair_status: 'Submitted',
          image_url: uploadedPaths.imagePath,
          video_url: uploadedPaths.videoPath,
        })
        .select()
        .single();

      if (repError) {
        console.error('[TRACE] RepairBookingWizard.tsx:726 ❌ repair_requests INSERT failed:', {
          code: repError.code,
          message: repError.message,
          details: repError.details,
        });
        throw repError;
      }

      const repairId = repairData.id;
      console.log('[TRACE] RepairBookingWizard.tsx:734 ✅ Booking API response received. Inserted repairId =', repairId);
      console.log('[TRACE] RepairBookingWizard.tsx:734 repairData payload:', JSON.stringify(repairData));

      // 5. Create initial status history milestone log
      const { error: histError } = await (supabase
        .from('repair_status_history') as any)
        .insert({
          repair_request_id: repairId,
          status: 'Submitted',
          remarks: 'Repair booking submitted via customer wizard.',
          changed_by: user?.id,
        });

      if (histError) {
        console.error('[DIAGNOSTIC] repair_status_history INSERT failed:', {
          code: histError.code,
          message: histError.message,
          details: histError.details,
        });
        throw histError;
      }

      // 6. Create payment invoice entry in payments table
      const { error: payError } = await (supabase
        .from('payments') as any)
        .insert({
          repair_request_id: repairId,
          customer_id: profile?.id || user?.id,
          amount: pricingBreakdown.totalPrice,
          payment_type: 'Repair',
          payment_status: 'Pending',
        });

      if (payError) {
        console.error('[DIAGNOSTIC] payments INSERT failed:', {
          code: payError.code,
          message: payError.message,
          details: payError.details,
        });
        throw payError;
      }

      // 7. Trigger notifications and audit logs
      try {
        await auditEngine.logRepairCreated(repairId, {
          userId: user!.id,
          role: 'customer',
          metadata: { brand, model },
        });
      } catch (auditErr) {
        console.error('[DIAGNOSTIC] audit log write failed:', auditErr);
      }

      try {
        const notifRes = await notificationEngine.triggerExtended({
          userId: user!.id,
          role: 'customer',
          templateName: 'repairSubmitted',
          entityId: repairId,
        });
        if (notifRes && !notifRes.success) {
          console.error('[DIAGNOSTIC] notifications trigger returned failure:', notifRes.error);
        }
      } catch (notifErr) {
        console.error('[DIAGNOSTIC] notifications trigger failed:', notifErr);
      }

      // 8. Idempotently generate Customer Pickup OTP for doorstep verification
      try {
        await otpEngine.getOrGenerateOtp(repairId, 'pickup');
      } catch (otpErr) {
        console.warn('Pickup OTP auto-generation warning:', otpErr);
      }

      // Trigger dynamic auto-dispatch loop for technician offer generation
      try {
        await assignmentEngine.autoDispatchTechnicians(repairId);
      } catch (dispatchErr) {
        console.warn('Auto-dispatch loop warning:', dispatchErr);
      }

      localStorage.removeItem('booking_draft_v1');

      // ─── RAZORPAY SECURE FLOW ───────────────────────────────────────────────
      console.group('[PCWyse] Razorpay Payment Flow');
      console.log('[Step 1] Loading Razorpay Checkout SDK from checkout.razorpay.com...');

      // STEP 1: Load SDK — checkout.razorpay.com ONLY. Never api.razorpay.com.
      const scriptLoaded = await paymentEngine.loadRazorpayScript();
      const sdkReady = scriptLoaded && !!(window as any).Razorpay;
      console.log('[Step 1] SDK loaded:', sdkReady, '| window.Razorpay:', typeof (window as any).Razorpay);

      if (!sdkReady) {
        console.warn('[Step 1] SDK failed to load. Navigating to dashboard.');
        console.groupEnd();
        toast.success('Repair request booked! Complete payment from dashboard.');
        navigate('/customer/dashboard');
        return;
      }

      // STEP 2: Create order via Edge Function (server-side — Secret Key NEVER in browser)
      console.log('[Step 2] Calling Edge Function: create-razorpay-order ...');
      toast.info('Creating secure payment session...');
      const orderResult = await paymentEngine.createOrderViaEdgeFunction(
        pricingBreakdown.totalPrice,
        repairId
      );
      console.log('[Step 2] Edge Function result:', orderResult);

      if (!orderResult.success || !orderResult.order_id) {
        console.error('[Step 2] Order creation failed:', orderResult.error);
        console.groupEnd();
        toast.error(orderResult.error || 'Payment order creation failed. Please check gateway setup.');
        navigate('/customer/dashboard');
        return;
      }

      // ─── OFFICIAL RAZORPAY CHECKOUT MODAL ──────────────────────────────────
      // Pure production Razorpay TEST/LIVE mode flow — NO mock paths
      console.log('[Step 3] Opening official Razorpay Checkout with order_id:', orderResult.order_id);
      const options = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_TJNgXRVVwutyRo',
        amount: orderResult.amount,
        currency: orderResult.currency || 'INR',
        order_id: orderResult.order_id,
        name: 'PCWyse Enterprise',
        description: `Repair — ${brand} ${model}`,
        image: '/vite.svg',
        handler: async (response: any) => {
          console.log('[Step 4] Payment response received. Sending to verify-razorpay-payment...');
          const verifyRes = await paymentEngine.verifyPaymentViaEdgeFunction({
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_signature: response.razorpay_signature,
            repair_request_id: repairId,
            amount: pricingBreakdown.totalPrice,
            user_id: user?.id,
          });

          console.log('[Step 4] Verification result:', verifyRes);
          console.groupEnd();

          if (verifyRes.success) {
            toast.success('🎉 Payment verified! Repair Request confirmed.');
            navigate('/customer/dashboard');
          } else {
            toast.error(verifyRes.error || 'Payment verification failed. Contact support.');
            navigate('/customer/dashboard');
          }
        },
        prefill: {
          name: profile?.full_name || 'Customer',
          email: profile?.email || user?.email || '',
          contact: profile?.phone_number || '',
        },
        theme: { color: '#4f46e5' },
        modal: {
          ondismiss: () => {
            console.log('[Step 3] Checkout dismissed by user.');
            console.groupEnd();
            paymentEngine.updatePaymentStatus(repairId, 'Pending');
            toast.info('Payment cancelled. Your repair is saved — complete payment from dashboard.');
            navigate('/customer/dashboard');
          },
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on('payment.failed', (response: any) => {
        console.error('[Step 3] Payment failed:', response.error);
        console.groupEnd();
        paymentEngine.updatePaymentStatus(repairId, 'Failed');
        toast.error(`Payment failed: ${response.error?.description || 'Transaction unsuccessful.'}`);
        navigate('/customer/dashboard');
      });

      console.log('[Step 3] Calling rzp.open() ...');
      rzp.open();
      // ─────────────────────────────────────────────────────────────────────────


    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Booking submission failed.');
    } finally {
      setIsSubmitting(false);
    }
  };


  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {showRestoreModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-lg p-6 max-w-md w-full shadow-2xl space-y-4 border border-slate-100">
            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              📂 Continue Previous Booking?
            </h3>
            <p className="text-xs text-neutral leading-relaxed">
              We found an incomplete laptop repair booking draft from a previous session. Would you like to resume where you left off or start a fresh one?
            </p>
            {draftToRestore && (
              <div className="bg-slate-50 rounded p-3 text-xs text-slate-600 space-y-1 border border-slate-100">
                <p><strong>Device:</strong> {draftToRestore.brand} {draftToRestore.model || 'Unknown Model'}</p>
                <p><strong>Step:</strong> {draftToRestore.currentStep || 1} / 7</p>
                <p><strong>Saved on:</strong> {new Date(draftToRestore.timestamp).toLocaleString()}</p>
              </div>
            )}
            <div className="flex gap-3 justify-end pt-2">
              <Button variant="outline" size="sm" onClick={handleStartFresh}>
                Start Fresh
              </Button>
              <Button variant="primary" size="sm" onClick={handleRestoreDraft}>
                Continue Draft
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* BUG 2 FIX: Block booking if profile phone number is missing (mandatory) */}
      {!profile?.phone_number && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-5 text-sm shadow space-y-3">
          <div className="flex items-start gap-3">
            <span className="text-2xl">📱</span>
            <div className="flex-1">
              <p className="font-extrabold text-amber-900 text-base">Phone Number Required</p>
              <p className="text-amber-800 font-semibold mt-1 leading-relaxed">
                A valid Indian mobile number is mandatory to book a repair.
                Your profile does not have a phone number saved.
              </p>
              <p className="text-amber-700 text-xs mt-2 font-medium">
                Please update your profile with a 10-digit Indian mobile number (starting with 6, 7, 8, or 9) before booking.
              </p>
            </div>
          </div>
          <Button
            onClick={() => navigate('/customer/profile?from=booking')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg text-sm transition shadow cursor-pointer"
          >
            ✏️ Update Profile Phone Number
          </Button>
        </div>
      )}
      {/* Wizard Progress Stepper */}
      <div className="flex items-center justify-between border-b pb-4 text-xs font-bold text-slate-500">
        <span>Step {currentStep} of 7</span>
        <div className="flex space-x-1.5">
          {Array(7)
            .fill(0)
            .map((_, i) => (
              <span
                key={i}
                className={`h-2.5 w-8 rounded transition-colors ${
                  i + 1 <= currentStep ? 'bg-primary' : 'bg-slate-200'
                }`}
              />
            ))}
        </div>
      </div>

      <Card className="p-6 border-slate-200 shadow-md">
        {/* STEP 1: Device Type, Brand & Model Selection */}
        {currentStep === 1 && (
          <div className="space-y-5 animate-fadeIn">
            <div>
              <h2 className="text-xl font-bold text-slate-800">Select Device Type</h2>
              <p className="text-xs text-neutral leading-relaxed">
                Choose your device type. Enabled devices can be booked immediately for service.
              </p>
            </div>

            {/* Multi-Device Type Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {deviceTypes.map((dt) => {
                const isSelected = selectedDeviceType?.id === dt.id || selectedDeviceType?.code === dt.code;
                const emojiMap: Record<string, string> = {
                  laptop: '💻',
                  mobile: '📱',
                  tablet: '📱',
                  desktop: '🖥️',
                  printer: '🖨️',
                  tv: '📺',
                  television: '📺',
                  refrigerator: '🧊',
                  washing_machine: '🧺',
                  air_conditioner: '❄️',
                  microwave: '🍿',
                  other: '🔧',
                };
                const emoji = emojiMap[dt.code] || dt.icon || '📱';
                return (
                  <button
                    key={dt.id || dt.code}
                    type="button"
                    onClick={() => {
                      if (dt.is_enabled) {
                        setSelectedDeviceType(dt);
                        setCustomBrandInput('');
                        setCustomModelInput('');
                      } else {
                        toast.info(`The ${dt.name} repair service is Coming Soon! Switch ON in Admin Portal to activate.`);
                      }
                    }}
                    className={`relative p-3 rounded-xl border text-left flex flex-col items-center justify-center transition-all ${
                      isSelected
                        ? 'border-primary bg-primary/10 shadow-md ring-2 ring-primary/30 scale-[1.02]'
                        : dt.is_enabled
                        ? 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 cursor-pointer'
                        : 'border-amber-200 bg-amber-50/50 hover:bg-amber-100/60 cursor-pointer'
                    }`}
                  >
                    <span className="text-2xl mb-1">{emoji}</span>
                    <span className="text-xs font-bold text-slate-800 text-center">{dt.name}</span>
                    {dt.is_enabled ? (
                      <span className="mt-1 bg-emerald-100 text-emerald-800 text-[9px] font-extrabold px-2 py-0.5 rounded-full uppercase">
                        Book Now
                      </span>
                    ) : (
                      <span className="mt-1 bg-amber-500 text-white text-[9px] font-extrabold px-2 py-0.5 rounded-full uppercase shadow-sm">
                        Coming Soon
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Dynamic Brand Dropdown */}
            <div className="space-y-1.5 border-t pt-4">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>{selectedDeviceType?.name || 'Device'} Brand</span>
                <span className="text-[10px] text-slate-400 font-medium">Database Loaded</span>
              </label>
              <select
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-medium bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20"
                value={selectedBrandObj?.id || brand}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'OTHER_CUSTOM') {
                    setSelectedBrandObj({ id: 'OTHER_CUSTOM', name: 'Other Brand' });
                    setBrand(customBrandInput || 'Other Brand');
                  } else {
                    const found = deviceBrands.find((b) => b.id === val || b.name === val);
                    if (found) {
                      setSelectedBrandObj(found);
                      setBrand(found.name);
                    } else {
                      setBrand(val);
                    }
                  }
                }}
              >
                {deviceBrands.map((b) => (
                  <option key={b.id || b.code || b.name} value={b.id || b.name}>
                    {b.name}
                  </option>
                ))}
                <option value="OTHER_CUSTOM">+ Other Brand (Specify)</option>
              </select>
              {selectedBrandObj?.id === 'OTHER_CUSTOM' && (
                <Input
                  required
                  placeholder="Enter custom brand name..."
                  value={customBrandInput}
                  onChange={(e) => {
                    setCustomBrandInput(e.target.value);
                    setBrand(e.target.value);
                  }}
                  className="mt-1"
                />
              )}
            </div>

            {/* Dynamic Model Dropdown */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Model Name</span>
                <span className="text-[10px] text-slate-400 font-medium">
                  {deviceModels.length > 0 ? `${deviceModels.length} models available` : 'Select or type model'}
                </span>
              </label>
              {deviceModels.length > 0 ? (
                <select
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-medium bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20"
                  value={model}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'OTHER_MODEL_CUSTOM') {
                      setModel(customModelInput || '');
                    } else {
                      setModel(val);
                    }
                  }}
                >
                  {deviceModels.map((m) => (
                    <option key={m.id || m.code} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                  <option value="OTHER_MODEL_CUSTOM">+ Other Model (Specify)</option>
                </select>
              ) : (
                <Input
                  required
                  placeholder="e.g. Model / Edition name..."
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                />
              )}
              {model === 'OTHER_MODEL_CUSTOM' && (
                <Input
                  required
                  placeholder="Enter custom model name..."
                  value={customModelInput}
                  onChange={(e) => {
                    setCustomModelInput(e.target.value);
                    setModel(e.target.value);
                  }}
                  className="mt-1"
                />
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Serial Number (Optional)</label>
              <Input
                placeholder="e.g. S/N 123456789"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* STEP 2: Address Details */}
        {currentStep === 2 && (
          <div className="space-y-4 animate-fadeIn">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-800">Select Pickup Location</h2>
                <p className="text-xs text-neutral">
                  Drag the pin or search to pinpoint your exact address.
                </p>
              </div>
              {savedAddresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setUseNewAddress(!useNewAddress);
                    if (useNewAddress) {
                      // fallback to default saved address selection
                      const def = savedAddresses.find((a) => a.is_default) || savedAddresses[0];
                      setSelectedAddressId(def.id);
                    }
                  }}
                  className="text-xs font-extrabold text-primary hover:underline bg-primary bg-opacity-5 px-2.5 py-1.5 rounded-lg border border-primary border-opacity-10"
                >
                  {useNewAddress ? 'Select Saved Address' : '+ Add New Address'}
                </button>
              )}
            </div>

            {!useNewAddress && savedAddresses.length > 0 ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700">Select Saved Address</label>
                  <Select
                    options={savedAddresses.map((a) => ({
                      value: a.id,
                      label: `[${parseAddressLabel(a.landmark)}] ${a.address_line}, ${a.city} (Landmark: ${parseLandmarkText(a.landmark) || 'None'})`,
                    }))}
                    value={selectedAddressId}
                    onChange={(e) => setSelectedAddressId(e.target.value)}
                  />
                </div>

                {/* Confirmation Card for Selected Saved Address */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                      📍 Pickup Location
                      <span className="bg-primary bg-opacity-10 text-primary px-2 py-0.5 rounded text-[10px] uppercase font-bold">
                        {addressLabel}
                      </span>
                    </span>
                    {isServiceable ? (
                      <span className="bg-success bg-opacity-15 text-success px-2 py-0.5 rounded text-[10px] font-bold">
                        ✓ Serviceable ({distanceKm.toFixed(1)} KM)
                      </span>
                    ) : (
                      <span className="bg-danger bg-opacity-15 text-danger px-2 py-0.5 rounded text-[10px] font-bold animate-pulse">
                        ❌ Not Serviceable ({distanceKm.toFixed(1)} KM)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 font-medium">
                    {savedAddresses.find((a) => a.id === selectedAddressId)?.address_line || ''}
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold border-t pt-2 mt-1">
                    <span>GPS Coordinates: {latitude.toFixed(5)}, {longitude.toFixed(5)}</span>
                    <span>Status: {gpsAccuracy}</span>
                  </div>
                </div>

                {/* Saved Address Map Viewport */}
                <div className="rounded-xl overflow-hidden border border-slate-200 shadow-inner relative">
                  <React.Suspense fallback={<div className="h-[200px] bg-slate-100 flex items-center justify-center font-bold text-slate-400 text-xs">Loading GIS Map...</div>}>
                    <Map
                      customerLocation={{ lat: latitude, lng: longitude }}
                      className="h-[200px]"
                    />
                  </React.Suspense>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Search Bar Overlaying Map controls */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="flex gap-2 flex-1">
                    <Input
                      placeholder="Search street, area, landmark..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleSearchAddress())}
                    />
                    <Button type="button" onClick={handleSearchAddress} disabled={isSearching} variant="outline" size="sm">
                      {isSearching ? 'Searching...' : 'Search'}
                    </Button>
                  </div>
                  <Button type="button" onClick={handleDetectLocation} variant="secondary" size="sm">
                    📍 Use Current Location
                  </Button>
                </div>

                {/* Hero Interactive Map Container */}
                <div className="rounded-xl overflow-hidden border border-slate-200 shadow-md relative group">
                  <React.Suspense fallback={<div className="h-[250px] bg-slate-100 flex items-center justify-center font-bold text-slate-400 text-xs">Loading GIS Map...</div>}>
                    <Map
                      customerLocation={{ lat: latitude, lng: longitude }}
                      onMarkerDragEnd={async (coords) => {
                        setGpsAccuracy('Pin Drop Approximate (drag to refine)');
                        await reverseGeocode(coords.lat, coords.lng);
                      }}
                      className="h-[250px]"
                    />
                  </React.Suspense>
                  {/* Floating Badges */}
                  <div className="absolute top-3 left-3 z-[1000] pointer-events-none">
                    {isServiceable ? (
                      <span className="bg-success text-white px-3 py-1 rounded-full text-xs font-bold shadow-md flex items-center gap-1">
                        ● Serviceable ({distanceKm.toFixed(1)} KM)
                      </span>
                    ) : (
                      <span className="bg-danger text-white px-3 py-1 rounded-full text-xs font-bold shadow-md flex items-center gap-1 animate-pulse">
                        ● Unserviceable ({distanceKm.toFixed(1)} KM)
                      </span>
                    )}
                  </div>
                </div>

                {/* Confirmation Card */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                      📍 Selected Pickup Point
                      <span className="bg-primary bg-opacity-10 text-primary px-2.5 py-0.5 rounded text-[10px] uppercase font-bold">
                        {addressLabel}
                      </span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-bold bg-white px-2 py-0.5 rounded border">
                      {gpsAccuracy}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 font-semibold leading-relaxed">
                    {addressLine ? `${addressLine}, ${city}, ${stateName} ${postalCode}` : 'Drag marker or select coordinates to geocode.'}
                  </p>
                  <div className="text-[10px] text-slate-500 font-semibold border-t pt-2 flex justify-between">
                    <span>Coordinates: {latitude.toFixed(5)}, {longitude.toFixed(5)}</span>
                    {!isServiceable && (
                      <span className="text-danger font-bold">⚠️ Maximum serviceable range: {SERVICE_CENTER_RADIUS_KM} KM from Hub</span>
                    )}
                  </div>
                </div>

                {/* Label Selection Buttons */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 block">Save address as</label>
                  <div className="flex gap-2">
                    {['Home', 'Office', 'Other'].map((lbl) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => setAddressLabel(lbl)}
                        className={`px-4 py-1.5 rounded-full text-xs font-extrabold transition-all border ${
                          addressLabel === lbl
                            ? 'bg-primary text-white border-primary shadow-md scale-[1.02]'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Detailed Address inputs */}
                <div className="space-y-3 pt-1">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">House/Flat No, Apartment, Street Name</label>
                    <Input
                      required
                      placeholder="e.g. Flat 302, Prestige Enclave, MG Road"
                      value={addressLine}
                      onChange={(e) => setAddressLine(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Landmark (Optional)</label>
                    <Input
                      placeholder="e.g. Next to Metro Gate A"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">City</label>
                      <Input
                        required
                        placeholder="e.g. New Delhi"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">State</label>
                      <Input
                        required
                        placeholder="e.g. Karnataka"
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Postal Code</label>
                    <Input
                      required
                      placeholder="e.g. 560001"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3: Issue Component Category & Preferred Times */}
        {currentStep === 3 && (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold text-slate-800">Problem Category & Pickup Schedule</h2>
            <p className="text-xs text-neutral">
              Select the primary component group and choose a convenient pickup date/time.
            </p>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Category</label>
              <Select
                options={[
                  { value: 'screen', label: 'Screen Damage / Display Flickers' },
                  { value: 'battery', label: 'Battery Issues / No Charging' },
                  { value: 'keyboard', label: 'Keyboard / Touchpad Malfunctions' },
                  { value: 'motherboard', label: 'Motherboard Failure / Boot loops' },
                  { value: 'liquid_damage', label: 'Spills / Liquid Intrusion' },
                  { value: 'software', label: 'OS Corruptions / Virus Removal' },
                  { value: 'other', label: 'Other hardware issues' },
                ]}
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Preferred Pickup Date</label>
                <Input
                  type="date"
                  min={TOMORROW_DATE_STRING} // tomorrow onwards
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Time Slot</label>
                <Select
                  options={[
                    { value: '10:00 AM - 01:00 PM', label: 'Morning (10 AM - 1 PM)' },
                    { value: '01:00 PM - 04:00 PM', label: 'Afternoon (1 PM - 4 PM)' },
                    { value: '04:00 PM - 07:00 PM', label: 'Evening (4 PM - 7 PM)' },
                  ]}
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: Issue Description */}
        {currentStep === 4 && (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold text-slate-800">Detailed Issue Description</h2>
            <p className="text-xs text-neutral leading-relaxed">
              Describe the events leading to the failure and all visible laptop error symptoms.
            </p>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Problem Details</label>
              <Textarea
                required
                rows={5}
                placeholder="Describe how the issue occurred..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* STEP 5: Media Uploads */}
        {currentStep === 5 && (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold text-slate-800">Image & Video Evidence</h2>
            <p className="text-xs text-neutral leading-relaxed">
              Upload clear images of hardware damage or a quick video explaining the malfunction.
            </p>
            
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Upload Image</label>
                <FileUpload accept="image/*" onFileSelect={handleImageSelect} />
                {uploadedImage && (
                  <p className="text-xs text-success font-semibold mt-1">✓ Selected: {uploadedImage.name}</p>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Upload Video</label>
                <FileUpload accept="video/*" onFileSelect={handleVideoSelect} />
                {uploadedVideo && (
                  <p className="text-xs text-success font-semibold mt-1">✓ Selected: {uploadedVideo.name}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 6: Service Priority */}
        {currentStep === 6 && (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold text-slate-800">Service Priority Level</h2>
            <p className="text-xs text-neutral leading-relaxed">
              Express and Urgent priorities speed up scheduling and diagnostic queues.
            </p>
            
            <div className="grid gap-3">
              {[
                { value: 'standard', label: 'Standard Service (3-5 business days)', desc: 'Regular queue handling.' },
                { value: 'express', label: 'Express Queue (+30% surcharge)', desc: 'Prioritized diagnostic assignment.' },
                { value: 'urgent', label: 'Urgent Dispatch (+60% surcharge)', desc: 'Immediate technician allocation.' },
              ].map((p) => (
                <label
                  key={p.value}
                  className={`flex flex-col p-4 border rounded-lg cursor-pointer transition-all hover:bg-slate-50 ${
                    priority === p.value ? 'border-primary bg-primary/5' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-slate-800 text-sm">{p.label}</span>
                    <input
                      type="radio"
                      name="priority"
                      checked={priority === p.value}
                      onChange={() => setPriority(p.value as PriorityLevel)}
                    />
                  </div>
                  <span className="text-xs text-neutral leading-relaxed">{p.desc}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* STEP 7: Cost Estimation breakdown */}
        {currentStep === 7 && (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold text-slate-800">Initial Price Breakdown & Confirmation</h2>
            <p className="text-xs text-neutral leading-relaxed">
              Calculated estimations based on diagnostic logistics, dispatch, and priority service levels.
            </p>
            
            {/* Promo code entry */}
            <div className="flex gap-2">
              <Input
                placeholder="Enter discount code (e.g. WELCOME10)"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const check = pricingEngine.validatePromo(promoCode);
                  if (check.isValid) {
                    toast.success(`Coupon applied! ${check.discountPercentage}% off!`);
                  } else {
                    toast.error('Invalid promotion code.');
                  }
                }}
              >
                Apply
              </Button>
            </div>

            {/* Price items */}
            <div className="border border-slate-200 bg-slate-50 p-4 rounded-lg text-sm space-y-2 text-slate-600 font-bold">
              <div className="flex justify-between">
                <span>Base Service Rate:</span>
                <span>${pricingBreakdown.basePrice}</span>
              </div>
              <div className="flex justify-between">
                <span>Priority Surcharge:</span>
                <span>${pricingBreakdown.prioritySurcharge}</span>
              </div>
              <div className="flex justify-between">
                <span>Delivery Logistics Fee:</span>
                <span>${pricingBreakdown.deliveryFee}</span>
              </div>
              <div className="flex justify-between">
                <span>Platform Commission Fee:</span>
                <span>${pricingBreakdown.platformFee}</span>
              </div>
              {pricingBreakdown.discountAmount > 0 && (
                <div className="flex justify-between text-success">
                  <span>Coupon Discount:</span>
                  <span>-${pricingBreakdown.discountAmount}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-900 border-t pt-2 font-extrabold">
                <span>Estimations Subtotal (Inc. 18% GST):</span>
                <span>${pricingBreakdown.totalPrice}</span>
              </div>
            </div>

            <div className="border border-slate-200 bg-white rounded-lg p-4 text-xs space-y-2 text-slate-600">
              <p><strong>Device:</strong> {brand} {model}</p>
              {serialNumber && <p><strong>Serial Number:</strong> {serialNumber}</p>}
              <p className="capitalize"><strong>Priority:</strong> {priority}</p>
              <p><strong>Problem Details:</strong> {description}</p>
              <p><strong>Pickup Schedule:</strong> {preferredDate} at {preferredTime}</p>
              <p>
                <strong>Pickup Location:</strong>{' '}
                <span className="bg-slate-100 px-1.5 py-0.5 rounded font-bold text-slate-800 mr-1 uppercase">
                  {addressLabel}
                </span>{' '}
                {useNewAddress
                  ? `${addressLine}, ${city}, ${stateName} ${postalCode}`
                  : savedAddresses.find((a) => a.id === selectedAddressId)
                    ? `${savedAddresses.find((a) => a.id === selectedAddressId).address_line}, ${savedAddresses.find((a) => a.id === selectedAddressId).city}`
                    : 'No address selected'}
              </p>
              <p className="flex items-center gap-1.5 mt-1">
                <strong>Serviceability:</strong>{' '}
                {isServiceable ? (
                  <span className="bg-success bg-opacity-10 text-success px-2 py-0.5 rounded text-[10px] font-bold">
                    ✓ Serviceable ({distanceKm.toFixed(1)} KM from Hub)
                  </span>
                ) : (
                  <span className="bg-danger bg-opacity-10 text-danger px-2 py-0.5 rounded text-[10px] font-bold">
                    ❌ Not Serviceable ({distanceKm.toFixed(1)} KM from Hub)
                  </span>
                )}
              </p>
              {uploadedImage && <p className="text-success font-semibold">✓ Attachments: Image uploaded</p>}
              {uploadedVideo && <p className="text-success font-semibold">✓ Attachments: Video uploaded</p>}
            </div>
          </div>
        )}

        {/* Footer Navigation Buttons */}
        <div className="flex items-center justify-between border-t pt-5 mt-6">
          <Button
            variant="outline"
            onClick={handlePrevStep}
            disabled={currentStep === 1 || isSubmitting || isUploadingFiles}
          >
            Back
          </Button>
          
          {currentStep < 7 ? (
            <Button onClick={handleNextStep}>
              Next Step
            </Button>
          ) : (
            <Button
              onClick={handleSubmitBooking}
              loading={isSubmitting || isUploadingFiles}
              disabled={isSubmitting || isUploadingFiles || !profile?.phone_number}
              title={!profile?.phone_number ? 'A valid phone number is required. Please update your profile.' : undefined}
            >
              Confirm & Book Order
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
};
export default RepairBookingWizard;
