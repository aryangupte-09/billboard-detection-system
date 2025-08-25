from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime
import base64
import aiofiles
from PIL import Image
import io
import json

# Import Emergent LLM integration
from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI(title="Billboard Detection API", description="AI-powered unauthorized billboard detection system")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Ensure uploads directory exists
UPLOAD_DIR = ROOT_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

# Define Models
class BillboardReport(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    user_name: str
    image_path: str
    latitude: float
    longitude: float
    address: Optional[str] = None
    violations: List[str] = []
    violation_details: Dict[str, Any] = {}
    confidence_score: float = 0.0
    status: str = "pending"  # pending, verified, dismissed
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    ai_analysis: Optional[str] = None

class BillboardReportCreate(BaseModel):
    user_name: str
    latitude: float
    longitude: float
    address: Optional[str] = None

class PermittedBillboard(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    license_number: str
    latitude: float
    longitude: float
    address: str
    max_width: float  # in meters
    max_height: float  # in meters
    permitted_content_types: List[str] = []
    expiry_date: datetime
    status: str = "active"  # active, expired, revoked
    created_at: datetime = Field(default_factory=datetime.utcnow)

class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    email: str
    phone: Optional[str] = None
    reports_count: int = 0
    points: int = 0  # Gamification points
    created_at: datetime = Field(default_factory=datetime.utcnow)

class UserCreate(BaseModel):
    name: str
    email: str
    phone: Optional[str] = None

class ViolationAnalysis(BaseModel):
    violations: List[str]
    confidence_score: float
    details: Dict[str, Any]
    analysis_text: str

# AI Analysis Function
async def analyze_billboard_image(image_path: str, latitude: float, longitude: float) -> ViolationAnalysis:
    """
    Analyze billboard image for violations using AI
    """
    try:
        # Initialize LLM Chat
        api_key = os.environ.get('EMERGENT_LLM_KEY')
        if not api_key:
            raise HTTPException(status_code=500, detail="AI service not configured")
        
        chat = LlmChat(
            api_key=api_key,
            session_id=f"billboard_analysis_{uuid.uuid4()}",
            system_message="""You are an expert billboard compliance inspector. Analyze images of billboards and identify potential violations based on Indian municipal regulations and the Model Outdoor Advertising Policy 2016.

Key violation categories to check for:
1. SIZE_VIOLATION: Billboard appears oversized for the location
2. PLACEMENT_VIOLATION: Near intersections, blocking traffic signals, poor visibility zones
3. STRUCTURAL_HAZARD: Poorly installed, damaged, tilted, or unsafe structures
4. CONTENT_VIOLATION: Inappropriate content, obscenities, political content, misinformation
5. LICENSE_VIOLATION: Missing QR codes, license information, or permit displays
6. ZONING_VIOLATION: Billboard in restricted zones (residential, heritage areas)

Respond in JSON format with:
{
    "violations": ["violation_type1", "violation_type2"],
    "confidence_score": 0.85,
    "details": {
        "size_assessment": "description",
        "placement_assessment": "description", 
        "structural_assessment": "description",
        "content_assessment": "description",
        "license_assessment": "description"
    },
    "analysis_text": "detailed analysis summary"
}"""
        )
        
        # Create image file reference using base64 encoding
        with open(image_path, 'rb') as img_file:
            image_base64 = base64.b64encode(img_file.read()).decode('utf-8')
        
        image_content = ImageContent(
            image_base64=image_base64
        )
        
        # Analyze the image
        user_message = UserMessage(
            text=f"Analyze this billboard image taken at coordinates {latitude}, {longitude}. Identify all potential violations and provide a detailed assessment.",
            file_contents=[image_content]
        )
        
        response = await chat.send_message(user_message)
        
        # Parse the JSON response
        try:
            # Clean the response text to remove markdown formatting
            response_text = response.strip()
            if response_text.startswith('```json'):
                response_text = response_text.replace('```json', '').replace('```', '').strip()
            
            analysis_data = json.loads(response_text)
            return ViolationAnalysis(**analysis_data)
        except json.JSONDecodeError as e:
            logger.error(f"JSON parsing error: {str(e)}, Raw response: {response}")
            # Fallback if JSON parsing fails
            return ViolationAnalysis(
                violations=["ANALYSIS_ERROR"],
                confidence_score=0.0,
                details={"error": f"Failed to parse AI response: {str(e)}"},
                analysis_text=response
            )
            
    except Exception as e:
        logger.error(f"AI analysis error: {str(e)}")
        return ViolationAnalysis(
            violations=["PROCESSING_ERROR"],
            confidence_score=0.0,
            details={"error": str(e)},
            analysis_text=f"Error during analysis: {str(e)}"
        )

# Check for nearby permitted billboards
async def check_nearby_permitted_billboards(latitude: float, longitude: float, radius_km: float = 0.1) -> List[PermittedBillboard]:
    """
    Find permitted billboards within radius of given coordinates
    """
    # Simple distance calculation (for demo purposes)
    permitted_billboards = await db.permitted_billboards.find().to_list(1000)
    nearby = []
    
    for billboard_data in permitted_billboards:
        billboard = PermittedBillboard(**billboard_data)
        # Simple distance calculation (approximate)
        lat_diff = abs(billboard.latitude - latitude)
        lng_diff = abs(billboard.longitude - longitude)
        distance = (lat_diff ** 2 + lng_diff ** 2) ** 0.5
        
        if distance <= radius_km / 111:  # Rough conversion to degrees
            nearby.append(billboard)
    
    return nearby

# API Routes
@api_router.get("/")
async def root():
    return {"message": "Billboard Detection API is running", "version": "1.0.0"}

@api_router.post("/users", response_model=User)
async def create_user(user_data: UserCreate):
    """Create a new user account"""
    # Check if user already exists
    existing_user = await db.users.find_one({"email": user_data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="User with this email already exists")
    
    user = User(**user_data.dict())
    await db.users.insert_one(user.dict())
    return user

@api_router.get("/users/{user_id}", response_model=User)
async def get_user(user_id: str):
    """Get user by ID"""
    user_data = await db.users.find_one({"id": user_id})
    if not user_data:
        raise HTTPException(status_code=404, detail="User not found")
    return User(**user_data)

@api_router.post("/reports", response_model=BillboardReport)
async def create_billboard_report(
    user_name: str = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    address: str = Form(None),
    image: UploadFile = File(...)
):
    """Submit a new billboard report with image"""
    try:
        # Validate image
        if not image.content_type.startswith('image/'):
            raise HTTPException(status_code=400, detail="File must be an image")
        
        # Save uploaded image
        image_filename = f"{uuid.uuid4()}_{image.filename}"
        image_path = UPLOAD_DIR / image_filename
        
        async with aiofiles.open(image_path, 'wb') as f:
            content = await image.read()
            await f.write(content)
        
        # Create user if doesn't exist
        user_id = str(uuid.uuid4())
        
        # Create initial report
        report_data = BillboardReportCreate(
            user_name=user_name,
            latitude=latitude,
            longitude=longitude,
            address=address
        )
        
        report = BillboardReport(
            user_id=user_id,
            image_path=str(image_path),
            **report_data.dict()
        )
        
        # Perform AI analysis
        analysis = await analyze_billboard_image(image_path, latitude, longitude)
        
        # Update report with analysis results
        report.violations = analysis.violations
        report.violation_details = analysis.details
        report.confidence_score = analysis.confidence_score
        report.ai_analysis = analysis.analysis_text
        
        # Check for nearby permitted billboards
        nearby_permitted = await check_nearby_permitted_billboards(latitude, longitude)
        if nearby_permitted:
            report.violation_details["nearby_permitted"] = [
                {"license": pb.license_number, "distance": "nearby"} for pb in nearby_permitted
            ]
        
        # Save report to database
        await db.billboard_reports.insert_one(report.dict())
        
        return report
        
    except Exception as e:
        logger.error(f"Error creating report: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to process report: {str(e)}")

@api_router.get("/reports", response_model=List[BillboardReport])
async def get_billboard_reports(status: Optional[str] = None, limit: int = 50):
    """Get billboard reports with optional status filter"""
    query = {}
    if status:
        query["status"] = status
    
    reports_data = await db.billboard_reports.find(query).sort("timestamp", -1).limit(limit).to_list(limit)
    return [BillboardReport(**report) for report in reports_data]

@api_router.get("/reports/{report_id}", response_model=BillboardReport)
async def get_billboard_report(report_id: str):
    """Get specific billboard report"""
    report_data = await db.billboard_reports.find_one({"id": report_id})
    if not report_data:
        raise HTTPException(status_code=404, detail="Report not found")
    return BillboardReport(**report_data)

@api_router.put("/reports/{report_id}/status")
async def update_report_status(report_id: str, status: str):
    """Update report status - for admin use"""
    if status not in ["pending", "verified", "dismissed"]:
        raise HTTPException(status_code=400, detail="Invalid status")
    
    result = await db.billboard_reports.update_one(
        {"id": report_id},
        {"$set": {"status": status}}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Report not found")
    
    return {"message": "Status updated successfully"}

@api_router.get("/dashboard/stats")
async def get_dashboard_stats():
    """Get dashboard statistics"""
    total_reports = await db.billboard_reports.count_documents({})
    pending_reports = await db.billboard_reports.count_documents({"status": "pending"})
    verified_violations = await db.billboard_reports.count_documents({"status": "verified"})
    
    # Get violation type counts
    pipeline = [
        {"$unwind": "$violations"},
        {"$group": {"_id": "$violations", "count": {"$sum": 1}}}
    ]
    violation_stats = await db.billboard_reports.aggregate(pipeline).to_list(100)
    
    return {
        "total_reports": total_reports,
        "pending_reports": pending_reports,
        "verified_violations": verified_violations,
        "violation_breakdown": {stat["_id"]: stat["count"] for stat in violation_stats}
    }

@api_router.get("/dashboard/heatmap")
async def get_heatmap_data():
    """Get heatmap data for violations"""
    reports = await db.billboard_reports.find(
        {"status": "verified"},
        {"latitude": 1, "longitude": 1, "violations": 1}
    ).to_list(1000)
    
    heatmap_data = []
    for report in reports:
        heatmap_data.append({
            "lat": report["latitude"],
            "lng": report["longitude"],
            "intensity": len(report.get("violations", [])),
            "violations": report.get("violations", [])
        })
    
    return {"heatmap_data": heatmap_data}

# Mock data initialization
@api_router.post("/admin/init-mock-data")
async def initialize_mock_data():
    """Initialize mock permitted billboards for testing"""
    mock_billboards = [
        PermittedBillboard(
            license_number="MH01/2024/001",
            latitude=19.0760,
            longitude=72.8777,
            address="Marine Drive, Mumbai",
            max_width=6.0,
            max_height=3.0,
            permitted_content_types=["commercial", "product"],
            expiry_date=datetime(2025, 12, 31),
            status="active"
        ),
        PermittedBillboard(
            license_number="DL01/2024/002", 
            latitude=28.6139,
            longitude=77.2090,
            address="Connaught Place, New Delhi",
            max_width=8.0,
            max_height=4.0,
            permitted_content_types=["commercial", "service"],
            expiry_date=datetime(2025, 6, 30),
            status="active"
        ),
        PermittedBillboard(
            license_number="KA01/2024/003",
            latitude=12.9716,
            longitude=77.5946,
            address="MG Road, Bangalore",
            max_width=5.0,
            max_height=2.5,
            permitted_content_types=["commercial"],
            expiry_date=datetime(2025, 9, 15),
            status="active"
        )
    ]
    
    # Clear existing mock data
    await db.permitted_billboards.delete_many({})
    
    # Insert mock data
    for billboard in mock_billboards:
        await db.permitted_billboards.insert_one(billboard.dict())
    
    return {"message": f"Initialized {len(mock_billboards)} mock permitted billboards"}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()