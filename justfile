# https://just.systems

default:
    @just -l

deploy-awk:
    cd awk && surge
