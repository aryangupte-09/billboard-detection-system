import React, { useState, useEffect } from "react";
import "./App.css";
import "./index.css"
import { BrowserRouter, Routes, Route } from "react-router-dom";
import axios from "axios";
import { Camera, MapPin, AlertTriangle, FileText, BarChart3, Shield, Users } from "lucide-react";



const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Components
const Header = () => (
  <header className="bg-red-600 text-white shadow-lg">
    <div className="container mx-auto px-4 py-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3"> 
          <Shield className="w-8 h-8" />
          <h1 className="text-xl font-bold">Billboard Guardian</h1>
        </div>
        <div className="text-sm opacity-90">
          Protecting Urban Landscapes
        </div>
      </div>
    </div>
  </header>
);

const Navigation = ({ activeTab, setActiveTab }) => (
  <nav className="bg-white shadow-md border-t-2 border-red-600">
    <div className="container mx-auto px-4">
      <div className="flex justify-around py-2">
        {[
          { id: 'report', icon: Camera, label: 'Report' },
          { id: 'dashboard', icon: BarChart3, label: 'Dashboard' },
          { id: 'reports', icon: FileText, label: 'Reports' },
          { id: 'about', icon: Users, label: 'About' }
        ].map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`flex flex-col items-center py-2 px-3 rounded-lg transition-colors ${
              activeTab === id 
                ? 'text-red-600 bg-red-50' 
                : 'text-gray-600 hover:text-red-600 hover:bg-gray-50'
            }`}
          >
            <Icon className="w-5 h-5 mb-1" />
            <span className="text-xs">{label}</span>
          </button>
        ))}
      </div>
    </div>
  </nav>
);

const ReportForm = () => {
  const [formData, setFormData] = useState({
    user_name: '',
    latitude: null,
    longitude: null,
    address: ''
  });
  const [image, setImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);

  const getCurrentLocation = () => {
    setLocationLoading(true);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setFormData(prev => ({
            ...prev,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
          }));
          setLocationLoading(false);
        },
        (error) => {
          console.error('Location error:', error);
          alert('Unable to get location. Please enter manually.');
          setLocationLoading(false);
        }
      );
    } else {
      alert('Geolocation not supported by this browser.');
      setLocationLoading(false);
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImage(file);
      const reader = new FileReader();
      reader.onload = (e) => setImagePreview(e.target.result);
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!image || !formData.user_name || !formData.latitude || !formData.longitude) {
      alert('Please fill all required fields and select an image.');
      return;
    }

    setLoading(true);
    try {
      const formDataToSend = new FormData();
      formDataToSend.append('user_name', formData.user_name);
      formDataToSend.append('latitude', formData.latitude);
      formDataToSend.append('longitude', formData.longitude);
      formDataToSend.append('address', formData.address);
      formDataToSend.append('image', image);

      const response = await axios.post(`${API}/reports`, formDataToSend, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      setResult(response.data);
      setFormData({ user_name: '', latitude: null, longitude: null, address: '' });
      setImage(null);
      setImagePreview(null);
    } catch (error) {
      console.error('Error submitting report:', error);
      alert('Failed to submit report. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    return (
      <div className="max-w-2xl mx-auto p-4">
        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="text-center mb-6">
            <div className={`inline-flex items-center px-4 py-2 rounded-full text-sm font-medium ${
              result.violations.length > 0 
                ? 'bg-red-100 text-red-800' 
                : 'bg-green-100 text-green-800'
            }`}>
              <AlertTriangle className="w-4 h-4 mr-2" />
              {result.violations.length > 0 ? 'Violations Detected' : 'No Violations Found'}
            </div>
          </div>

          <h2 className="text-xl font-bold mb-4">Analysis Results</h2>
          
          {result.violations.length > 0 && (
            <div className="mb-6">
              <h3 className="font-semibold mb-3 text-red-700">Detected Violations:</h3>
              <div className="space-y-2">
                {result.violations.map((violation, index) => (
                  <div key={index} className="bg-red-50 border border-red-200 rounded-lg p-3">
                    <span className="font-medium text-red-800">
                      {violation.replace('_', ' ').toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mb-6">
            <h3 className="font-semibold mb-2">Confidence Score:</h3>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div 
                className="bg-red-600 h-2 rounded-full" 
                style={{ width: `${result.confidence_score * 100}%` }}
              ></div>
            </div>
            <span className="text-sm text-gray-600">
              {Math.round(result.confidence_score * 100)}% confident
            </span>
          </div>

          {result.ai_analysis && (
            <div className="mb-6">
              <h3 className="font-semibold mb-2">AI Analysis:</h3>
              <p className="text-sm text-gray-700 bg-gray-50 p-3 rounded-lg">
                {result.ai_analysis}
              </p>
            </div>
          )}

          <div className="flex space-x-4">
            <button
              onClick={() => setResult(null)}
              className="flex-1 bg-red-600 text-white py-2 px-4 rounded-lg hover:bg-red-700 transition-colors"
            >
              Submit Another Report
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-4">
      <div className="bg-white rounded-lg shadow-lg p-6">
        <h2 className="text-xl font-bold mb-6">Report Unauthorized Billboard</h2>
        
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Your Name *
            </label>
            <input
              type="text"
              value={formData.user_name}
              onChange={(e) => setFormData(prev => ({ ...prev, user_name: e.target.value }))}
              className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
              placeholder="Enter your name"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Billboard Image *
            </label>
            <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-gray-300 border-dashed rounded-lg">
              <div className="space-y-1 text-center">
                {imagePreview ? (
                  <div className="mb-4">
                    <img src={imagePreview} alt="Preview" className="mx-auto h-32 w-auto rounded-lg" />
                  </div>
                ) : (
                  <Camera className="mx-auto h-12 w-12 text-gray-400" />
                )}
                <div className="flex text-sm text-gray-600">
                  <label className="relative cursor-pointer bg-white rounded-md font-medium text-red-600 hover:text-red-500 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-red-500">
                    <span>Upload a photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageChange}
                      className="sr-only"
                      required
                    />
                  </label>
                  <p className="pl-1">or drag and drop</p>
                </div>
                <p className="text-xs text-gray-500">PNG, JPG, GIF up to 10MB</p>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Location *
            </label>
            <div className="space-y-3">
              <button
                type="button"
                onClick={getCurrentLocation}
                disabled={locationLoading}
                className="w-full flex items-center justify-center px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                <MapPin className="w-4 h-4 mr-2" />
                {locationLoading ? 'Getting Location...' : 'Get Current Location'}
              </button>
              
              <div className="grid grid-cols-2 gap-4">
                <input
                  type="number"
                  step="any"
                  value={formData.latitude || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, latitude: parseFloat(e.target.value) }))}
                  className="p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                  placeholder="Latitude"
                  required
                />
                <input
                  type="number"
                  step="any"
                  value={formData.longitude || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, longitude: parseFloat(e.target.value) }))}
                  className="p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                  placeholder="Longitude"
                  required
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Address (Optional)
            </label>
            <input
              type="text"
              value={formData.address}
              onChange={(e) => setFormData(prev => ({ ...prev, address: e.target.value }))}
              className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
              placeholder="Enter address or landmark"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-red-600 text-white py-3 px-6 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Analyzing...' : 'Submit Report'}
          </button>
        </form>
      </div>
    </div>
  );
};

const Dashboard = () => {
  const [stats, setStats] = useState(null);
  const [heatmapData, setHeatmapData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const [statsResponse, heatmapResponse] = await Promise.all([
          axios.get(`${API}/dashboard/stats`),
          axios.get(`${API}/dashboard/heatmap`)
        ]);
        setStats(statsResponse.data);
        setHeatmapData(heatmapResponse.data.heatmap_data);
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center items-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-4">
      <h2 className="text-2xl font-bold mb-6">Dashboard</h2>
      
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="flex items-center">
              <FileText className="w-8 h-8 text-blue-600 mr-3" />
              <div>
                <p className="text-sm text-gray-600">Total Reports</p>
                <p className="text-2xl font-bold">{stats.total_reports}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="flex items-center">
              <AlertTriangle className="w-8 h-8 text-yellow-600 mr-3" />
              <div>
                <p className="text-sm text-gray-600">Pending Review</p>
                <p className="text-2xl font-bold">{stats.pending_reports}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="flex items-center">
              <Shield className="w-8 h-8 text-red-600 mr-3" />
              <div>
                <p className="text-sm text-gray-600">Verified Violations</p>
                <p className="text-2xl font-bold">{stats.verified_violations}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {stats && stats.violation_breakdown && Object.keys(stats.violation_breakdown).length > 0 && (
        <div className="bg-white rounded-lg shadow-lg p-6 mb-8">
          <h3 className="text-lg font-semibold mb-4">Violation Types</h3>
          <div className="space-y-3">
            {Object.entries(stats.violation_breakdown).map(([type, count]) => (
              <div key={type} className="flex justify-between items-center">
                <span className="text-sm text-gray-700">
                  {type.replace('_', ' ').toUpperCase()}
                </span>
                <span className="bg-red-100 text-red-800 px-2 py-1 rounded-full text-sm">
                  {count}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {heatmapData.length > 0 && (
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h3 className="text-lg font-semibold mb-4">Recent Violations Map</h3>
          <div className="space-y-3">
            {heatmapData.slice(0, 10).map((point, index) => (
              <div key={index} className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                <div>
                  <span className="text-sm font-medium">
                    {point.lat.toFixed(4)}, {point.lng.toFixed(4)}
                  </span>
                  <div className="text-xs text-gray-600 mt-1">
                    Violations: {point.violations.join(', ')}
                  </div>
                </div>
                <span className="bg-red-600 text-white px-2 py-1 rounded-full text-sm">
                  {point.intensity}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const ReportsList = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    const fetchReports = async () => {
      try {
        const response = await axios.get(`${API}/reports?limit=20`);
        setReports(response.data);
      } catch (error) {
        console.error('Error fetching reports:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchReports();
  }, []);

  const filteredReports = reports.filter(report => 
    filter === 'all' || report.status === filter
  );

  if (loading) {
    return (
      <div className="flex justify-center items-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-4">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold">Reports</h2>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500"
        >
          <option value="all">All Reports</option>
          <option value="pending">Pending</option>
          <option value="verified">Verified</option>
          <option value="dismissed">Dismissed</option>
        </select>
      </div>

      <div className="space-y-4">
        {filteredReports.map((report) => (
          <div key={report.id} className="bg-white rounded-lg shadow-md p-6">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="font-semibold text-lg">{report.user_name}</h3>
                <p className="text-sm text-gray-600">
                  {new Date(report.timestamp).toLocaleDateString()} at{' '}
                  {new Date(report.timestamp).toLocaleTimeString()}
                </p>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                report.status === 'verified' 
                  ? 'bg-green-100 text-green-800'
                  : report.status === 'dismissed'
                  ? 'bg-gray-100 text-gray-800'
                  : 'bg-yellow-100 text-yellow-800'
              }`}>
                {report.status.toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-600 mb-2">
                  <MapPin className="inline w-4 h-4 mr-1" />
                  {report.latitude.toFixed(4)}, {report.longitude.toFixed(4)}
                </p>
                {report.address && (
                  <p className="text-sm text-gray-600 mb-2">{report.address}</p>
                )}
                <p className="text-sm text-gray-600">
                  Confidence: {Math.round(report.confidence_score * 100)}%
                </p>
              </div>
              
              {report.violations.length > 0 && (
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Violations:</p>
                  <div className="flex flex-wrap gap-2">
                    {report.violations.map((violation, index) => (
                      <span
                        key={index}
                        className="bg-red-100 text-red-800 px-2 py-1 rounded-full text-xs"
                      >
                        {violation.replace('_', ' ')}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const About = () => (
  <div className="max-w-4xl mx-auto p-4">
    <div className="bg-white rounded-lg shadow-lg p-8">
      <h2 className="text-2xl font-bold mb-6">About Billboard Guardian</h2>
      
      <div className="space-y-6">
        <section>
          <h3 className="text-lg font-semibold mb-3">Our Mission</h3>
          <p className="text-gray-700">
            Billboard Guardian is an AI-powered platform designed to combat unauthorized billboards 
            in urban landscapes. We empower citizens to report violations and help municipal 
            authorities maintain organized, safe, and aesthetically pleasing cities.
          </p>
        </section>

        <section>
          <h3 className="text-lg font-semibold mb-3">Key Features</h3>
          <ul className="list-disc list-inside space-y-2 text-gray-700">
            <li>AI-powered billboard violation detection</li>
            <li>Real-time image analysis and reporting</li>
            <li>Geolocation-based compliance checking</li>
            <li>Citizen engagement and reporting system</li>
            <li>Administrative dashboard for authorities</li>
            <li>Violation heatmaps and analytics</li>
          </ul>
        </section>

        <section>
          <h3 className="text-lg font-semibold mb-3">Violation Types We Detect</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { type: 'Size Violations', desc: 'Oversized billboards exceeding permitted dimensions' },
              { type: 'Placement Issues', desc: 'Poor placement near intersections or blocking signs' },
              { type: 'Structural Hazards', desc: 'Poorly installed or damaged billboard structures' },
              { type: 'Content Violations', desc: 'Inappropriate or prohibited content' },
              { type: 'License Issues', desc: 'Missing permits or license information' },
              { type: 'Zoning Violations', desc: 'Billboards in restricted zones' }
            ].map((item, index) => (
              <div key={index} className="bg-gray-50 p-4 rounded-lg">
                <h4 className="font-medium text-red-700 mb-2">{item.type}</h4>
                <p className="text-sm text-gray-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h3 className="text-lg font-semibold mb-3">Privacy & Data Security</h3>
          <p className="text-gray-700 mb-3">
            We take your privacy seriously. All uploaded images and location data are:
          </p>
          <ul className="list-disc list-inside space-y-1 text-gray-700">
            <li>Used solely for billboard violation analysis</li>
            <li>Processed with AI without human review of personal information</li>
            <li>Stored securely with encryption</li>
            <li>Never shared with third parties without consent</li>
            <li>Automatically anonymized for statistical analysis</li>
          </ul>
        </section>

        <section className="bg-red-50 p-4 rounded-lg">
          <h3 className="text-lg font-semibold mb-3 text-red-800">Important Disclaimer</h3>
          <p className="text-red-700 text-sm">
            By uploading images and location data, you consent to their use for billboard 
            violation analysis. Please ensure you have the right to photograph and report 
            the billboard location. This system is for compliance monitoring purposes only.
          </p>
        </section>
      </div>
    </div>
  </div>
);

function App() {
  const [activeTab, setActiveTab] = useState('report');

  const renderContent = () => {
    switch (activeTab) {
      case 'report':
        return <ReportForm />;
      case 'dashboard':
        return <Dashboard />;
      case 'reports':
        return <ReportsList />;
      case 'about':
        return <About />;
      default:
        return <ReportForm />;
    }
  };

  return (
    <div className="App min-h-screen bg-gray-50">
      <BrowserRouter>
        <Header />
        <Navigation activeTab={activeTab} setActiveTab={setActiveTab} />
        <main className="py-6">
          {renderContent()}
        </main>
      </BrowserRouter>
    </div>
  );
}

export default App;