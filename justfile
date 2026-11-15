# https://just.systems

default:
    @just -l

test:
    node tests/awk.test.cjs
    node tests/arcade.test.cjs

deploy:
    cd awk && surge publish
