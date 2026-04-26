import time

from stock_trading_app.broker_api import StubBrokerApi
from stock_trading_app.price_stream import StubPriceWebSocket
from stock_trading_app.repository import PositionRepository
from stock_trading_app.trading_service import TradingService


def main() -> None:
    repository = PositionRepository()
    broker = StubBrokerApi()
    service = TradingService(repository, broker)
    stream = StubPriceWebSocket()

    # CREATE
    apple = service.create_position(symbol="AAPL", quantity=10, buy_price=175.0)
    tesla = service.create_position(symbol="TSLA", quantity=5, buy_price=220.0)

    # READ
    print("Open positions:", service.list_positions())

    # UPDATE
    updated = service.update_position_quantity(apple.id, 12)
    print("Updated position quantity:", updated)

    # Simulated websocket stream
    stream.connect(
        symbols=["AAPL", "TSLA", "MSFT"],
        on_message=service.process_price_tick,
    )

    time.sleep(2.5)
    print("AAPL evaluation:", service.evaluate_position(apple.id))
    print("TSLA evaluation:", service.evaluate_position(tesla.id))

    # DELETE (close)
    closed = service.close_position(tesla.id)
    print("Closed position:", closed)

    stream.disconnect()


if __name__ == "__main__":
    main()
