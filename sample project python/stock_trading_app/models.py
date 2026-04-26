from dataclasses import dataclass
from datetime import datetime


@dataclass
class Position:
    id: int
    symbol: str
    quantity: int
    buy_price: float
    created_at: datetime
    status: str = "OPEN"


@dataclass
class PriceTick:
    symbol: str
    price: float
    timestamp: datetime
