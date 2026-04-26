import random
import threading
import time
from datetime import datetime
from typing import Callable, Iterable

from .models import PriceTick


class StubPriceWebSocket:
    """
    Simulated websocket: pushes random price ticks on a background thread.
    """

    def __init__(self) -> None:
        self._running = False
        self._thread: threading.Thread | None = None

    def connect(self, symbols: Iterable[str], on_message: Callable[[PriceTick], None]) -> None:
        symbols = list(symbols)
        if self._running or not symbols:
            return

        self._running = True

        def _emit_ticks() -> None:
            base_prices = {symbol: random.uniform(80.0, 250.0) for symbol in symbols}
            while self._running:
                symbol = random.choice(symbols)
                base_prices[symbol] += random.uniform(-2.5, 2.5)
                tick = PriceTick(
                    symbol=symbol,
                    price=round(max(base_prices[symbol], 1.0), 2),
                    timestamp=datetime.utcnow(),
                )
                on_message(tick)
                time.sleep(0.7)

        self._thread = threading.Thread(target=_emit_ticks, daemon=True)
        self._thread.start()

    def disconnect(self) -> None:
        self._running = False
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=1.0)
