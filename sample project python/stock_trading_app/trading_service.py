from datetime import datetime
from typing import Dict, List

from .broker_api import StubBrokerApi
from .models import Position, PriceTick
from .repository import PositionRepository


class TradingService:
    def __init__(self, repository: PositionRepository, broker_api: StubBrokerApi) -> None:
        self._repository = repository
        self._broker_api = broker_api
        self._id_counter = 0
        self._latest_prices: Dict[str, float] = {}

    # CRUD: Create
    def create_position(self, symbol: str, quantity: int, buy_price: float) -> Position:
        self._id_counter += 1
        self._broker_api.place_order(symbol=symbol, quantity=quantity, side="BUY")
        position = Position(
            id=self._id_counter,
            symbol=symbol.upper(),
            quantity=quantity,
            buy_price=buy_price,
            created_at=datetime.utcnow(),
        )
        return self._repository.save(position)

    # CRUD: Read
    def list_positions(self) -> List[Position]:
        return self._repository.list_all()

    def get_position(self, position_id: int) -> Position:
        position = self._repository.get(position_id)
        if not position:
            raise ValueError(f"Position not found: {position_id}")
        return position

    # CRUD: Update
    def update_position_quantity(self, position_id: int, quantity: int) -> Position:
        position = self.get_position(position_id)
        position.quantity = quantity
        return self._repository.save(position)

    # CRUD: Delete (close position)
    def close_position(self, position_id: int) -> Position:
        position = self.get_position(position_id)
        self._broker_api.place_order(symbol=position.symbol, quantity=position.quantity, side="SELL")
        position.status = "CLOSED"
        self._repository.save(position)
        self._repository.delete(position_id)
        return position

    def process_price_tick(self, tick: PriceTick) -> None:
        self._latest_prices[tick.symbol.upper()] = tick.price

    def evaluate_position(self, position_id: int) -> dict:
        position = self.get_position(position_id)
        current_price = self._latest_prices.get(position.symbol)
        if current_price is None:
            return {
                "position_id": position.id,
                "symbol": position.symbol,
                "message": "No live price available yet",
            }

        pnl_per_unit = current_price - position.buy_price
        total_pnl = pnl_per_unit * position.quantity
        state = "PROFIT" if total_pnl >= 0 else "LOSS"
        return {
            "position_id": position.id,
            "symbol": position.symbol,
            "buy_price": position.buy_price,
            "current_price": current_price,
            "quantity": position.quantity,
            "pnl": round(total_pnl, 2),
            "state": state,
        }
