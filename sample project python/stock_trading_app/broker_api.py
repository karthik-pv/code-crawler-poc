from typing import Dict


class StubBrokerApi:
    """Simulates external broker order endpoints."""

    def __init__(self) -> None:
        self._orders: Dict[str, dict] = {}
        self._counter = 0

    def place_order(self, symbol: str, quantity: int, side: str) -> dict:
        self._counter += 1
        order_id = f"ORD-{self._counter:04d}"
        order = {
            "order_id": order_id,
            "symbol": symbol,
            "quantity": quantity,
            "side": side.upper(),
            "status": "FILLED",
            "source": "stub-broker",
        }
        self._orders[order_id] = order
        return order

    def cancel_order(self, order_id: str) -> dict:
        order = self._orders.get(order_id)
        if not order:
            return {"order_id": order_id, "status": "NOT_FOUND"}
        order["status"] = "CANCELLED"
        return order
